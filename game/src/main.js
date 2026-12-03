// Golden Hour GP — boot and the one loop.
// Input is read every frame, the world advances in fixed 1/60 s steps, and the
// renderer paints what is there. Screens: title, countdown, play, paused, over.
//
// ?seed=N fixes the trackside layout. ?shot=start|play|drift|end stages that
// scene instead of running the loop, paints it and sets window.__shotReady.
import * as THREE from 'three';
import { BEST_KEY, DRIVERS, LAPS, RACERS, STEP } from './config.js';
import { createRandom } from './random.js';
import { createCarState, racePosition, stepCar } from './physics.js';
import { aiInput, autopilotInput, createAiDriver } from './opponents.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer } from './render.js';
import { createHud } from './hud.js';
import { createAudio } from './audio.js';
import { stageShot, driftCamera } from './shots.js';

const MAX_FRAME = 0.25;
const COUNTDOWN_MS = 3000;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
const rng = createRandom(seed);

const canvas = document.getElementById('scene');
const status = document.getElementById('status');
const renderer = createRenderer(canvas, rng);
const track = renderer.track;
const hud = createHud();
const audio = createAudio();
const input = createInput(canvas);

const PLAYER = 0;
let states = [];
let ais = [];
let screen = 'title';
let countdownLeft = 0;
let countdownShown = -1;
let cameraOverride = null;
let bestLapMs = readBest();
let carsAdded = false;

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}
function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off: the best lap then lasts this visit only.
  }
}

function reset() {
  states = [];
  ais = [];
  // Player starts at the back of the grid (slot 4); rivals ahead of them.
  states.push(createCarState(track, 0, 4));
  for (let i = 1; i < RACERS; i += 1) {
    states.push(createCarState(track, i, i - 1));
    ais.push(createAiDriver(i));
  }
  if (!carsAdded) {
    for (let i = 0; i < RACERS; i += 1) renderer.addCar(DRIVERS[i]);
    carsAdded = true;
  }
  for (const s of states) {
    s.raceTime = 0;
    s.lapStart = 0;
  }
}

/** One fixed step for every car. `playerInput` null means the autopilot drives. */
function stepAll(dt, playerInput) {
  const me = states[PLAYER];
  const events = {};
  const pInput = playerInput ?? autopilotInput(track, me);
  me.braking = pInput.brake > 0;
  stepCar(track, me, pInput, dt, events);
  for (let i = 1; i < RACERS; i += 1) {
    const s = states[i];
    const aiEvents = {};
    const aInput = aiInput(track, s, ais[i - 1], me.progress, dt);
    s.braking = aInput.brake > 0;
    stepCar(track, s, aInput, dt, aiEvents);
    if (aiEvents.finished && screen === 'play') {
      // A rival finishing first is worth a banner, not a full stop.
      hud.banner(`${DRIVERS[s.driverIndex].name} FINISHED`, 1800);
    }
  }
  if (events.lap) {
    audio.lap();
    if (events.lap.lap === LAPS) hud.banner('FINAL LAP', 1800);
    else hud.banner(`LAP ${events.lap.lap + 1}`, 1400);
  }
  if (events.finished) finishRace();
  if (events.scrape) audio.scrape();
  return events;
}

function startRace() {
  reset();
  cameraOverride = null;
  screen = 'countdown';
  countdownLeft = COUNTDOWN_MS;
  countdownShown = -1;
  hud.hidePanel();
  hud.countdown('3');
  audio.unlock();
  status.textContent = 'Get ready. Three, two, one, go.';
}

function finishRace() {
  const me = states[PLAYER];
  if (!me.finished) {
    me.finished = true;
    me.finishTime = me.raceTime;
    if (me.lapTimes.length < LAPS) me.lapTimes.push(Math.round((me.raceTime - me.lapStart) * 1000));
  }
  screen = 'over';
  audio.finish();
  const best = me.lapTimes.length > 0 ? Math.min(...me.lapTimes) : 0;
  if (best > 0 && (bestLapMs === 0 || best < bestLapMs)) {
    bestLapMs = best;
    saveBest(best);
  }
  hud.showResults(states, PLAYER);
  status.textContent = `Race over. You finished ${racePosition(states, me)} of ${RACERS}.`;
}

function showTitle() {
  reset();
  screen = 'title';
  hud.showTitle(bestLapMs);
}

function runGame() {
  showTitle();
  let accumulator = 0;
  let last = performance.now();

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_RESTART && (screen === 'play' || screen === 'paused' || screen === 'over')) {
      startRace();
      return;
    }
    if (actions & ACTION_CONFIRM && (screen === 'title' || screen === 'over')) {
      audio.unlock();
      startRace();
    } else if (actions & ACTION_PAUSE && screen === 'play') {
      screen = 'paused';
      hud.showPaused();
      status.textContent = 'Paused.';
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === 'paused') {
      screen = 'play';
      hud.hidePanel();
      status.textContent = 'Playing.';
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === 'play' || screen === 'countdown') {
      while (accumulator >= STEP && (screen === 'play' || screen === 'countdown')) {
        if (screen === 'countdown') {
          countdownLeft -= STEP * 1000;
          const shown = Math.ceil(countdownLeft / 1000);
          if (shown !== countdownShown && shown >= 1) {
            countdownShown = shown;
            hud.countdown(String(shown));
            audio.beep(false);
          }
          if (countdownLeft <= 0) {
            screen = 'play';
            hud.hideCountdown();
            hud.banner('GO!', 1200);
            audio.beep(true);
            for (const s of states) {
              s.raceTime = 0;
              s.lapStart = 0;
            }
          }
        } else {
          const pInput = {
            steer: input.steer(),
            throttle: input.throttle(),
            brake: input.brake(),
            handbrake: input.handbrake(),
          };
          stepAll(STEP, pInput);
          const me = states[PLAYER];
          audio.update(me.speed * 3.6, pInput.throttle, Math.abs(me.slip) > 0.5);
        }
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    if (screen === 'play' || screen === 'countdown') hud.update(states, PLAYER, track);
    renderer.draw(states, PLAYER, STEP, now / 1000, cameraOverride);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === 'play') {
      screen = 'paused';
      hud.showPaused();
      status.textContent = 'Paused.';
    }
  });

  requestAnimationFrame(frame);
}

function runShot(name) {
  // The staging functions drive the real physics, then a few rendered frames
  // settle the camera, smoke and skid marks before the screenshot. states/ais
  // are live getters: staging re-creates the race, and the paint loop must see
  // the newest arrays, not a snapshot taken before the race started.
  const game = {
    get states() {
      return states;
    },
    get ais() {
      return ais;
    },
    track,
    reset,
    startRace,
    finishRace,
    stepAll,
    showTitle,
    setCameraOverride(o) {
      cameraOverride = o;
    },
  };
  stageShot(name, game);
  // stageShot re-created the race through the module's reset(); the live states
  // array is the module's — the game's snapshot is stale after startRace.
  if (name === 'play') renderer.snapCamera(states, PLAYER);
  if (name === 'play' || name === 'drift') hud.hideCountdown();
  if (name === 'end') hud.showResults(states, PLAYER);
  if (name === 'start') hud.showTitle(bestLapMs);
  let painted = 0;
  const targetFrames = name === 'start' || name === 'end' ? 10 : 30;
  function paint() {
    if (name === 'play' || name === 'drift') {
      // Keep driving a little so smoke and skid marks build up in frame.
      // In the drift shot the handbrake stays on at first, so the slide (and
      // its smoke) is still happening when the shutter falls.
      if (name === 'drift' && painted < 8) {
        const ap = autopilotInput(track, states[PLAYER]);
        stepAll(STEP, { steer: ap.steer, throttle: 1, brake: 0, handbrake: true });
      } else {
        stepAll(STEP, null);
      }
      if (name === 'drift') cameraOverride = driftCamera(game);
    }
    if (name === 'play' || name === 'drift') hud.update(states, PLAYER, track);
    renderer.draw(states, PLAYER, STEP, performance.now() / 1000, cameraOverride);
    painted += 1;
    if (painted < targetFrames) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

if (shot) runShot(shot);
else runGame();

// A read-only handle for play-testing and validation (positions, lap state).
window.__game = {
  get states() {
    return states;
  },
  get screen() {
    return screen;
  },
  track,
};
