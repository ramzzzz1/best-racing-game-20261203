// The four rivals: each follows a racing line (a slow sine weave across the road)
// at its own pace band, slowing for corners by their curvature, and rubber-bands
// toward the player so the field stays close for a whole race.
import { AI, TRACK } from './config.js';

/** Per-driver AI state: a phase for the racing-line weave and a target pace. */
export function createAiDriver(driverIndex) {
  return {
    driverIndex,
    phase: driverIndex * 1.7,
    pace: AI.pace[driverIndex - 1] ?? AI.pace[0],
  };
}

/** Curvature ahead of a sample, as a 0..1 tightness (0 = straight, 1 = hairpin). */
function cornerTightness(track, index, lookAhead) {
  const a = Math.abs(track.frameAt(index + lookAhead).turn);
  const b = Math.abs(track.frameAt(index + lookAhead * 2).turn);
  return Math.min(1, Math.max(a, b) * 90);
}

export function aiInput(track, state, ai, playerProgress, dt) {
  void dt;
  // Rubber-band: a rival far behind the player runs faster, one far ahead slower.
  const gap = playerProgress - state.progress;
  const help = Math.max(-AI.maxRubber, Math.min(AI.maxRubber, (gap / 100) * AI.rubberBand * 100 * 0.09));
  let target = ai.pace + help;
  const tight = cornerTightness(track, state.index, 26);
  target *= 1 - tight * (1 - AI.cornerSlow);

  // Racing line: a point ahead on the curve, woven across the road.
  const look = 18 + state.speed * 0.55;
  const aheadSamples = Math.round(look / (track.totalLength / TRACK.samples));
  const frame = track.frameAt(state.index + aheadSamples);
  const weave = Math.sin(state.progress * 0.004 + ai.phase) * 3.2;
  const tx = frame.pos.x + -frame.tan.z * weave;
  const tz = frame.pos.z + frame.tan.x * weave;
  const wantHeading = Math.atan2(tx - state.x, tz - state.z);
  let diff = wantHeading - state.heading;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, diff * 2.2));
  const throttle = state.speed < target ? 1 : 0;
  const brake = state.speed > target * 1.12 ? 1 : 0;
  return { steer, throttle, brake, handbrake: false };
}

/** Autopilot for the player car in staged screenshots: same idea, player pace. */
export function autopilotInput(track, state) {
  const ai = { driverIndex: 0, phase: 0.4, pace: 52 };
  return aiInput(track, state, ai, state.progress, 0);
}
