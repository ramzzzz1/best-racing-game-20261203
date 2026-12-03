// The DOM HUD: lap, position, speed, drift meter, minimap, countdown and panels.
// The 3D view stays clean — every number lives in glass panels at the edges.
import { LAPS, DRIVERS } from './config.js';
import { formatLapTime } from './physics.js';
import { drawMinimap } from './render.js';

const $ = (id) => document.getElementById(id);

export function createHud() {
  const els = {
    lapBox: $('lapBox'),
    lapText: $('lapText'),
    lapTimes: $('lapTimes'),
    posBox: $('posBox'),
    posText: $('posText'),
    posSub: $('posSub'),
    speedBox: $('speedBox'),
    speedText: $('speedText'),
    speedSub: $('speedSub'),
    driftBox: $('driftBox'),
    driftFill: $('driftFill'),
    driftHint: $('driftHint'),
    mapBox: $('mapBox'),
    minimap: $('minimap'),
    countdown: $('countdown'),
    banner: $('banner'),
    panel: $('panel'),
    panelCard: $('panelCard'),
    panelCta: $('panelCta'),
    panelKeys: $('panelKeys'),
    results: $('results'),
    status: $('status'),
  };
  const ordinal = (n) => (n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`);

  function showRace() {
    for (const el of [els.lapBox, els.posBox, els.speedBox, els.driftBox, els.mapBox]) el.classList.remove('hidden');
  }
  function hideRace() {
    for (const el of [els.lapBox, els.posBox, els.speedBox, els.driftBox, els.mapBox]) el.classList.add('hidden');
  }

  return {
    showTitle(bestMs) {
      hideRace();
      els.panel.classList.remove('hidden');
      els.results.classList.add('hidden');
      els.panelKeys.classList.remove('hidden');
      els.panelCta.textContent = 'PRESS SPACE OR CLICK TO RACE';
      els.panelCta.classList.remove('hidden');
      document.querySelector('#panelCard h1').textContent = 'GOLDEN HOUR GP';
      document.querySelector('#panelCard h2').textContent = 'SUNSET RING · 3 LAPS · 5 CARS';
      document.querySelector('#panelCard p').innerHTML = bestMs
        ? `Chase the last light around a golden-hour circuit. Brake late, drift the hairpin, chain the colours blue &rarr; orange &rarr; pink and release for a mini-turbo. Beat four rivals over three laps.<br><br>Your best lap here: <b>${formatLapTime(bestMs)}</b>`
        : 'Chase the last light around a golden-hour circuit. Brake late, drift the hairpin, chain the colours blue &rarr; orange &rarr; pink and release for a mini-turbo. Beat four rivals over three laps.';
      els.status.textContent = 'Golden Hour GP. Press Space or click to race.';
    },
    showPaused() {
      els.panel.classList.remove('hidden');
      els.results.classList.add('hidden');
      els.panelCta.textContent = 'PRESS P TO RESUME · R TO RESTART';
      document.querySelector('#panelCard h1').textContent = 'PAUSED';
      document.querySelector('#panelCard h2').textContent = 'THE SUN IS WAITING';
      document.querySelector('#panelCard p').textContent = 'Take a breath. The circuit is not going anywhere — the light is, though.';
    },
    showResults(states, playerIndex) {
      hideRace();
      els.panel.classList.remove('hidden');
      els.panelCta.classList.add('hidden');
      els.panelKeys.classList.add('hidden');
      const me = states[playerIndex];
      const place = states.filter((s) => s !== me && (s.finished ? s.finishTime : Infinity) < (me.finished ? me.finishTime : Infinity)).length + 1;
      document.querySelector('#panelCard h1').textContent = me.finished ? `YOU FINISHED ${ordinal(place).toUpperCase()}!` : 'RACE OVER';
      document.querySelector('#panelCard h2').textContent = `SUNSET RING · TOTAL ${formatLapTime(Math.round(me.finishTime * 1000))}`;
      document.querySelector('#panelCard p').textContent = place === 1
        ? 'Champion of the golden hour. The sun sets on your victory lap.'
        : 'The sun sets — next time, brake later into the hairpin.';
      const order = [...states].sort((a, b) => (a.finished ? a.finishTime : 1e9) - (b.finished ? b.finishTime : 1e9));
      els.results.innerHTML = order.map((s, i) => {
        const driver = DRIVERS[s.driverIndex];
        const cls = s === me ? ' class="me"' : '';
        const time = s.finished ? formatLapTime(Math.round(s.finishTime * 1000)) : 'DNF';
        return `<div${cls}>${i + 1}. ${driver.name} — ${time}</div>`;
      }).join('') + `<div style="margin-top:8px;color:#ffd9a8">Best lap: ${me.lapTimes.length ? formatLapTime(Math.min(...me.lapTimes)) : '--:--.---'} &nbsp;·&nbsp; Press Space to race again</div>`;
      els.results.classList.remove('hidden');
      els.status.textContent = `Race over. You finished ${ordinal(place)}.`;
    },
    hidePanel() {
      els.panel.classList.add('hidden');
    },
    countdown(value) {
      els.countdown.classList.remove('hidden');
      els.countdown.textContent = value;
    },
    hideCountdown() {
      els.countdown.classList.add('hidden');
    },
    banner(text, ms = 1600) {
      els.banner.textContent = text;
      els.banner.classList.remove('hidden');
      window.setTimeout(() => els.banner.classList.add('hidden'), ms);
    },
    update(states, playerIndex, track) {
      const me = states[playerIndex];
      showRace();
      els.lapText.textContent = `LAP ${Math.min(me.lap, LAPS)}/${LAPS}`;
      const last = me.lapTimes[me.lapTimes.length - 1];
      const best = me.lapTimes.length > 0 ? Math.min(...me.lapTimes) : null;
      els.lapTimes.textContent = `LAST ${last ? formatLapTime(last) : '--:--.---'} · BEST ${best ? formatLapTime(best) : '--:--.---'}`;
      const score = (s) => (s.finished ? 1e9 - s.finishTime : s.lap * 1e6 + s.progress);
      let place = 1;
      for (const s of states) if (s !== me && score(s) > score(me)) place += 1;
      els.posText.textContent = `P${place}`;
      els.posSub.textContent = `of ${states.length} · Sunset Ring`;
      els.speedText.textContent = String(Math.round(me.speed * 3.6));
      els.speedSub.textContent = me.offTrack ? 'OFF TRACK — SLOWING' : me.turbo > 0 ? 'MINI-TURBO!' : 'TOP 223 km/h';
      const charge = Math.min(1, me.drift / 1.6);
      els.driftFill.style.width = `${Math.round(charge * 100)}%`;
      els.driftHint.textContent = me.turbo > 0
        ? 'MINI-TURBO!'
        : me.driftStage === 3 ? 'PINK — release for max boost!'
        : me.driftStage === 2 ? 'ORANGE — hold it…'
        : me.driftStage === 1 ? 'BLUE — drift charging…'
        : me.speed > 18 ? 'Hold Space + steer to drift' : '';
      drawMinimap(els.minimap, track, states, playerIndex);
    },
  };
}
