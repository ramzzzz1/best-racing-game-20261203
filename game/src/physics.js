// Arcade driving: one state per car, one fixed-step update.
// Position lives in world XZ; the track lookup turns it into progress (arc length)
// and a lateral offset, which is where laps, checkpoints, off-track slowdown and
// the guardrail all come from. Drift builds slip; releasing a charged drift
// fires a mini-turbo. The same step drives the player and the autopilot.
import { CAR, LAPS, TRACK } from './config.js';

const CHECKPOINTS = [0.25, 0.5, 0.75];

export function createCarState(track, driverIndex, gridSlot) {
  const start = track.frameAt(0);
  const left = { x: -start.tan.z, z: start.tan.x };
  // Grid: two columns behind the line, player at the back of the pack.
  const row = Math.floor(gridSlot / 2);
  const col = gridSlot % 2 === 0 ? -1 : 1;
  const back = -6 - row * 7;
  const x = start.pos.x + left.x * col * 3.4 - start.tan.x * back;
  const z = start.pos.z + left.z * col * 3.4 - start.tan.z * back;
  return {
    driverIndex,
    x,
    z,
    heading: Math.atan2(start.tan.x, start.tan.z),
    speed: 0,
    slip: 0,
    drift: 0,           // seconds of continuous drift, 0 when not drifting
    driftStage: 0,      // 0 none, 1 blue, 2 orange, 3 pink
    turbo: 0,           // seconds of mini-turbo left
    index: 0,           // nearest track sample
    lateral: col * 3.4,
    progress: 0,        // metres raced, for positions
    lap: 1,
    lapStart: 0,
    lapTimes: [],
    checkpoints: 0,     // bitmask of checkpoints passed this lap
    finished: false,
    finishTime: 0,
    offTrack: false,
    scraping: false,
    raceTime: 0,
  };
}

/** Place a car at the line for a staged screenshot (no countdown). */
export function placeAtLine(track, state, sOffset, lateral) {
  const idx = Math.floor((sOffset / track.totalLength) * TRACK.samples) % TRACK.samples;
  const frame = track.frameAt(idx);
  const left = { x: -frame.tan.z, z: frame.tan.x };
  state.x = frame.pos.x + left.x * lateral;
  state.z = frame.pos.z + left.z * lateral;
  state.heading = Math.atan2(frame.tan.x, frame.tan.z);
  state.index = idx;
  state.lateral = lateral;
  state.progress = sOffset;
  state.speed = 0;
  state.slip = 0;
}

/**
 * Advance one car a fixed step.
 * `input` is { steer: -1..1, throttle: 0..1, brake: 0..1, handbrake: bool }.
 * `events` collects what happened (lap, drift stage up, turbo fired, scrape).
 * Returns the events object.
 */
export function stepCar(track, state, input, dt, events) {
  state.raceTime += dt;
  const prevIndex = state.index;

  // --- longitudinal ---
  let target = CAR.topSpeed;
  if (state.turbo > 0) {
    target *= CAR.turboBoost;
    state.turbo -= dt;
  }
  if (input.throttle > 0) state.speed += CAR.accel * input.throttle * dt * (1 - state.speed / (target * 1.15));
  if (input.brake > 0) state.speed -= CAR.brake * input.brake * dt;
  state.speed -= state.speed * CAR.drag * dt * (state.speed / CAR.topSpeed);
  if (state.offTrack) {
    state.speed -= state.speed * CAR.offTrackDrag * dt;
    if (state.speed > CAR.offTrackCap) state.speed = Math.max(CAR.offTrackCap, state.speed - 30 * dt);
  }
  if (state.speed < 0) state.speed = 0;
  if (state.speed > target * 1.5) state.speed = target * 1.5;

  // --- steering and drift ---
  const steerAuthority = CAR.steerRate + (CAR.steerAtSpeed - CAR.steerRate) * Math.min(1, state.speed / CAR.topSpeed);
  const handbrake = input.handbrake && state.speed > 12;
  const turn = input.steer * steerAuthority * (handbrake ? 1.7 : 1) * Math.min(1, state.speed / 8 + 0.25);
  state.heading += turn * dt;
  const wantSlip = input.steer * (handbrake ? 0.85 : 0.35) * Math.min(1, state.speed / 30);
  const slipRate = handbrake ? 3.2 : CAR.grip;
  state.slip += (wantSlip - state.slip) * Math.min(1, slipRate * dt);
  if (Math.abs(input.steer) < 0.1) state.slip *= Math.max(0, 1 - CAR.grip * dt);

  const drifting = Math.abs(state.slip) > CAR.driftSlip && state.speed > 18;
  if (drifting) {
    state.drift += dt;
    const stage = state.drift > CAR.driftCharge ? 3 : state.drift > CAR.driftCharge * 0.6 ? 2 : 1;
    if (stage > state.driftStage) {
      state.driftStage = stage;
      events.driftStage = stage;
    }
    // Drift scrubs a little speed but keeps the car sliding.
    state.speed -= state.speed * 0.12 * dt;
  } else if (state.drift > 0.25 && state.driftStage >= 1) {
    // Released a charged drift: mini-turbo.
    state.turbo = CAR.turboTime;
    events.turbo = true;
    state.drift = 0;
    state.driftStage = 0;
  } else {
    state.drift = 0;
    state.driftStage = 0;
  }

  // --- move ---
  const moveHeading = state.heading + state.slip;
  const vx = Math.sin(moveHeading) * state.speed;
  const vz = Math.cos(moveHeading) * state.speed;
  state.x += vx * dt;
  state.z += vz * dt;

  // --- track frame, off-track and guardrail ---
  const idx = track.nearestIndex(state.x, state.z, prevIndex);
  const frame = track.frameAt(idx);
  const dx = state.x - frame.pos.x;
  const dz = state.z - frame.pos.z;
  const lateral = dx * -frame.tan.z + dz * frame.tan.x;
  state.index = idx;
  state.lateral = lateral;
  const half = TRACK.halfWidth;
  state.offTrack = Math.abs(lateral) > half + 0.6;
  state.scraping = false;
  if (Math.abs(lateral) > half + TRACK.curbWidth + 1.6) {
    // Guardrail: push back onto the road. Only a hit that drives INTO the rail
    // costs speed; sliding along it (or back toward the road) just clamps the
    // position, so a car grinding the wall keeps its pace and can steer back.
    const clamped = Math.sign(lateral) * (half + TRACK.curbWidth + 1.6);
    const left = { x: -frame.tan.z, z: frame.tan.x };
    const outward = Math.sin(moveHeading) * left.x * Math.sign(lateral) + Math.cos(moveHeading) * left.z * Math.sign(lateral);
    state.x = frame.pos.x + left.x * clamped;
    state.z = frame.pos.z + left.z * clamped;
    state.lateral = clamped;
    if (outward > 0.5) {
      state.heading = Math.atan2(frame.tan.x, frame.tan.z) + (state.heading - Math.atan2(frame.tan.x, frame.tan.z)) * 0.4;
      state.speed *= 0.55;
      state.slip *= 0.4;
      state.scraping = true;
      events.scrape = true;
    }
  }

  // --- progress, checkpoints, laps ---
  let delta = idx - prevIndex;
  if (delta > TRACK.samples / 2) delta -= TRACK.samples;
  if (delta < -TRACK.samples / 2) delta += TRACK.samples;
  const stepLength = (track.totalLength / TRACK.samples) * delta;
  state.progress += stepLength;
  const lapFraction = ((state.progress % track.totalLength) + track.totalLength) % track.totalLength / track.totalLength;
  for (let c = 0; c < CHECKPOINTS.length; c += 1) {
    if (lapFraction > CHECKPOINTS[c] && !(state.checkpoints & (1 << c))) {
      state.checkpoints |= 1 << c;
    }
  }
  // Crossed the line with every checkpoint: a lap counts.
  const prevLapFraction = ((state.progress - stepLength) % track.totalLength + track.totalLength) % track.totalLength / track.totalLength;
  if (prevLapFraction > 0.9 && lapFraction < 0.1 && state.checkpoints === 0b111) {
    const lapMs = Math.round((state.raceTime - state.lapStart) * 1000);
    state.lapTimes.push(lapMs);
    events.lap = { lap: state.lap, ms: lapMs };
    state.lap += 1;
    state.lapStart = state.raceTime;
    state.checkpoints = 0;
    if (state.lap > LAPS && !state.finished) {
      state.finished = true;
      state.finishTime = state.raceTime;
      events.finished = true;
    }
  }
  return events;
}

/** Race position (1-based) from progress, laps finished first. */
export function racePosition(states, me) {
  const score = (s) => (s.finished ? 1e9 - s.finishTime : s.lap * 1e6 + s.progress);
  const mine = score(me);
  let place = 1;
  for (const other of states) {
    if (other !== me && score(other) > mine) place += 1;
  }
  return place;
}

export function formatLapTime(ms) {
  if (ms == null) return '--:--.---';
  const total = Math.floor(ms / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  const millis = Math.floor(ms % 1000);
  return `${minutes}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}
