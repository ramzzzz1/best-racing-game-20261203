// Staged screenshot scenes behind ?shot=start|play|drift|end.
// Each one plays the real rules forward from a fresh race — the autopilot drives
// the player's car with the same physics a human would — so the frame is what a
// short game really looks like, and the same seed always gives the same frame.
import { TRACK } from './config.js';
import { placeAtLine } from './physics.js';
import { autopilotInput } from './opponents.js';

/** Run the race forward `seconds` with the autopilot driving every car. */
export function simulate(game, seconds) {
  const steps = Math.round(seconds / (1 / 60));
  for (let i = 0; i < steps; i += 1) {
    game.stepAll(1 / 60, null);
    if (game.states[0].finished) break;
  }
}

/** Grid view: low camera on the outside of the start straight, gantry in frame. */
export function stageStart(game) {
  game.reset();
  const track = game.track;
  const start = track.frameAt(0);
  const left = { x: -start.tan.z, z: start.tan.x };
  const camX = start.pos.x - left.x * 15 + start.tan.x * 26;
  const camZ = start.pos.z - left.z * 15 + start.tan.z * 26;
  const lookX = start.pos.x + start.tan.x * 8;
  const lookZ = start.pos.z + start.tan.z * 8;
  game.setCameraOverride({ x: camX, y: 3.4, z: camZ, lx: lookX, ly: 1.2, lz: lookZ, fov: 55 });
  game.showTitle();
}

/** Mid-race: the pack still bunched, chasing through the S-bends, chase camera. */
export function stagePlay(game) {
  game.reset();
  game.startRace();
  simulate(game, 14);
  game.setCameraOverride(null);
}

/** A drift shot: the player slides through the tightest corner, smoke and skid marks. */
export function stageDrift(game) {
  game.reset();
  game.startRace();
  // The tightest corner on the circuit.
  let bestIdx = 0;
  let bestTurn = 0;
  for (let i = 0; i < TRACK.samples; i += 1) {
    const t = Math.abs(game.track.frameAt(i).turn);
    if (t > bestTurn) {
      bestTurn = t;
      bestIdx = i;
    }
  }
  const apexIdx = (bestIdx + 10) % TRACK.samples;
  const s = (apexIdx / TRACK.samples) * game.track.totalLength;
  const me = game.states[0];
  // Inside of the corner: the direction the tangent is turning toward.
  const f0 = game.track.frameAt(apexIdx);
  const f1 = game.track.frameAt(apexIdx + 12);
  const inside = Math.sign((f1.tan.x - f0.tan.x) * -f0.tan.z + (f1.tan.z - f0.tan.z) * f0.tan.x) || 1;
  // Start on the outside edge; the slide carries the car toward the inside.
  placeAtLine(game.track, me, s, -inside * 4.5);
  me.speed = 30;
  me.progress = s;
  // Pre-charge the drift so smoke and skid marks appear from the first frame.
  const steer0 = autopilotInput(game.track, me).steer;
  me.slip = 0.7 * (steer0 >= 0 ? 1 : -1);
  me.drift = 1.1;
  me.driftStage = 2;
}

/** Side camera that tracks the sliding player, recomputed every painted frame. */
export function driftCamera(game) {
  const me = game.states[0];
  const side = { x: -Math.cos(me.heading), z: Math.sin(me.heading) };
  return {
    x: me.x + side.x * 15,
    y: 4.2,
    z: me.z + side.z * 15,
    lx: me.x,
    ly: 1.2,
    lz: me.z,
    fov: 58,
  };
}

/** The finish: the player crosses the line first and the results panel shows. */
export function stageEnd(game) {
  game.reset();
  game.startRace();
  // The player needs a win for this shot: give the rivals a slow day.
  for (const ai of game.ais) ai.pace = 38;
  simulate(game, 220);
  // Let the rivals cross the line too, so the results table shows real times.
  for (let i = 0; i < 90 * 60 && !game.states.slice(1).every((s) => s.finished); i += 1) {
    game.stepAll(1 / 60, null);
  }
  const me = game.states[0];
  if (!me.finished) {
    // Nudge the player across the line if the sim ran out.
    placeAtLine(game.track, me, game.track.totalLength * 0.995, 0);
    me.lap = 3;
    me.checkpoints = 0b111;
    me.progress = game.track.totalLength * 2 + game.track.totalLength * 0.995;
  }
  game.finishRace();
  const start = game.track.frameAt(0);
  const left = { x: -start.tan.z, z: start.tan.x };
  game.setCameraOverride({
    x: start.pos.x + left.x * 22 + start.tan.x * 30,
    y: 6,
    z: start.pos.z + left.z * 22 + start.tan.z * 30,
    lx: start.pos.x,
    ly: 1.5,
    lz: start.pos.z,
    fov: 55,
  });
}

export function stageShot(name, game) {
  if (name === 'play') stagePlay(game);
  else if (name === 'drift') stageDrift(game);
  else if (name === 'end') stageEnd(game);
  else stageStart(game);
  void TRACK;
}
