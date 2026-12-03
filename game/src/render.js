// The 3D view: renderer, chase camera with speed FOV and shake, tyre smoke,
// permanent skid marks, and the minimap. The HUD itself lives in the DOM.
import * as THREE from 'three';
import { TRACK } from './config.js';
import { createTrack, createSky, glowTexture } from './track.js';
import { buildCar } from './car.js';

const SMOKE_POOL = 90;
const SKID_POOL = 420;

export function createRenderer(canvas, rng) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const { sun } = createSky(scene, renderer);
  const track = createTrack(scene, rng);

  const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 2000);
  const camState = { pos: new THREE.Vector3(0, 8, -14), look: new THREE.Vector3() };

  // ---- tyre smoke: a pool of fading sprites ----
  const smokeTex = glowTexture();
  const smokePool = [];
  for (let i = 0; i < SMOKE_POOL; i += 1) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: smokeTex, color: 0xd8d2c8, transparent: true, opacity: 0, depthWrite: false,
    }));
    sprite.scale.set(1, 1, 1);
    scene.add(sprite);
    smokePool.push({ sprite, life: 0, max: 1, vx: 0, vy: 0, vz: 0 });
  }
  let smokeCursor = 0;
  function puff(x, y, z, big) {
    const p = smokePool[smokeCursor];
    smokeCursor = (smokeCursor + 1) % SMOKE_POOL;
    p.sprite.position.set(x, y, z);
    p.life = 1;
    p.max = big ? 1.5 : 0.9;
    p.vx = (rng.next() - 0.5) * 1.5;
    p.vy = 1.2 + rng.next();
    p.vz = (rng.next() - 0.5) * 1.5;
    p.sprite.scale.set(1.2, 1.2, 1);
  }

  // ---- skid marks: dark strips laid on the asphalt, kept forever (capped) ----
  const skidMat = new THREE.MeshBasicMaterial({ color: 0x141414, transparent: true, opacity: 0.55, depthWrite: false });
  const skidGeo = new THREE.PlaneGeometry(0.42, 1.6);
  const skidGroup = new THREE.Group();
  scene.add(skidGroup);
  const skidMarks = [];
  function addSkid(x, z, heading) {
    const mesh = new THREE.Mesh(skidGeo, skidMat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = -heading;
    mesh.position.set(x, 0.04 + skidMarks.length * 0.00001, z);
    if (skidMarks.length >= SKID_POOL) {
      const old = skidMarks.shift();
      skidGroup.remove(old);
    }
    skidGroup.add(mesh);
    skidMarks.push(mesh);
  }

  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize);

  // ---- cars ----
  const cars = [];
  function addCar(driver) {
    const built = buildCar(driver, scene.environment);
    scene.add(built.group);
    const car = { ...built, driver };
    cars.push(car);
    return car;
  }

  let shake = 0;
  function draw(states, playerIndex, dt, time, cameraOverride) {
    const player = states[playerIndex];
    const speedKmh = player.speed * 3.6;

    if (cameraOverride) {
      camera.position.set(cameraOverride.x, cameraOverride.y, cameraOverride.z);
      camera.lookAt(cameraOverride.lx, cameraOverride.ly, cameraOverride.lz);
      if (Math.abs(camera.fov - cameraOverride.fov) > 0.05) {
        camera.fov = cameraOverride.fov;
        camera.updateProjectionMatrix();
      }
      camState.pos.set(cameraOverride.x, cameraOverride.y, cameraOverride.z);
    } else {
      // Camera: chase behind the player, wider FOV and a little shake at speed.
      const back = 8 + player.speed * 0.03;
      const up = 3.4 + player.speed * 0.008;
      const heading = player.heading + player.slip * 0.5;
      const wantX = player.x - Math.sin(heading) * back;
      const wantZ = player.z - Math.cos(heading) * back;
      const k = Math.min(1, dt * 5.5);
      camState.pos.x += (wantX - camState.pos.x) * k;
      camState.pos.z += (wantZ - camState.pos.z) * k;
      camState.pos.y += (up - camState.pos.y) * k;
      shake = Math.max(0, shake - dt * 2.2);
      const targetShake = (player.offTrack ? 0.35 : 0) + (player.speed > 50 ? 0.12 : 0) + (Math.abs(player.slip) > 0.5 ? 0.15 : 0);
      shake = Math.max(shake, targetShake);
      camera.position.set(
        camState.pos.x + (rng.next() - 0.5) * shake,
        camState.pos.y + (rng.next() - 0.5) * shake * 0.6,
        camState.pos.z + (rng.next() - 0.5) * shake,
      );
      camState.look.set(
        player.x + Math.sin(player.heading) * 8,
        1.2,
        player.z + Math.cos(player.heading) * 8,
      );
      camera.lookAt(camState.look);
      const wantFov = 60 + Math.min(12, player.speed * 0.18) + (player.turbo > 0 ? 4 : 0);
      if (Math.abs(camera.fov - wantFov) > 0.05) {
        camera.fov += (wantFov - camera.fov) * Math.min(1, dt * 4);
        camera.updateProjectionMatrix();
      }
    }

    // Keep the sun's shadow box centred on the player.
    sun.position.set(player.x - 180, 140, player.z - 260);
    sun.target.position.set(player.x, 0, player.z);
    sun.target.updateMatrixWorld();

    // Place every car mesh and spin its wheels.
    for (let i = 0; i < states.length; i += 1) {
      const s = states[i];
      const car = cars[i];
      car.group.position.set(s.x, 0, s.z);
      car.group.rotation.y = s.heading;
      // Lean into the slide: roll the body with slip, pitch a touch under braking.
      car.group.rotation.z = -s.slip * 0.35;
      const spin = (s.speed * dt) / 0.38;
      for (const wheel of car.wheels) wheel.rotation.x += spin;
      car.brakeGlow.material.opacity = s.braking ? 0.85 : 0.08;
      car.brakeMat.emissiveIntensity = s.braking ? 2.2 : 0.6;
      // Smoke and skids from the rear wheels while drifting or scraping.
      if ((Math.abs(s.slip) > 0.5 && s.speed > 18) || s.scraping) {
        const rear = -1.45;
        for (const side of [-0.95, 0.95]) {
          const wx = s.x + Math.sin(s.heading) * rear + Math.cos(s.heading) * side;
          const wz = s.z + Math.cos(s.heading) * rear - Math.sin(s.heading) * side;
          if (rng.next() < 0.6) puff(wx, 0.4, wz, s.scraping);
          if (Math.abs(s.slip) > 0.5) addSkid(wx, wz, s.heading);
        }
      }
    }

    // Smoke ages: rise, grow, fade.
    for (const p of smokePool) {
      if (p.life <= 0) continue;
      p.life -= dt / p.max;
      if (p.life <= 0) {
        p.sprite.material.opacity = 0;
        continue;
      }
      p.sprite.position.x += p.vx * dt;
      p.sprite.position.y += p.vy * dt;
      p.sprite.position.z += p.vz * dt;
      const grow = 1 + (1 - p.life) * 3.2;
      p.sprite.scale.set(grow, grow, 1);
      p.sprite.material.opacity = p.life * 0.5;
    }

    renderer.render(scene, camera);
    void time;
  }

  /** Fixed camera for a staged screenshot: position + look target, FOV. */
  function setCamera(x, y, z, lx, ly, lz, fov) {
    camera.position.set(x, y, z);
    camera.lookAt(lx, ly, lz);
    camera.fov = fov;
    camera.updateProjectionMatrix();
    camState.pos.set(x, y, z);
    camState.look.set(lx, ly, lz);
  }

  function drawStill(states) {
    for (let i = 0; i < states.length; i += 1) {
      const s = states[i];
      const car = cars[i];
      car.group.position.set(s.x, 0, s.z);
      car.group.rotation.y = s.heading;
      car.group.rotation.z = -s.slip * 0.35;
      car.brakeGlow.material.opacity = s.braking ? 0.85 : 0.08;
    }
    sun.position.set(states[0].x - 180, 140, states[0].z - 260);
    sun.target.position.set(states[0].x, 0, states[0].z);
    sun.target.updateMatrixWorld();
    renderer.render(scene, camera);
  }

  /** Put the chase camera straight behind a car: used by staged screenshots,
      where the camera has no frames to catch up from its start position. */
  function snapCamera(states, playerIndex) {
    const player = states[playerIndex];
    const back = 8 + player.speed * 0.03;
    const up = 3.4 + player.speed * 0.008;
    const heading = player.heading + player.slip * 0.5;
    camState.pos.set(
      player.x - Math.sin(heading) * back,
      up,
      player.z - Math.cos(heading) * back,
    );
    camState.look.set(
      player.x + Math.sin(player.heading) * 10,
      1.2,
      player.z + Math.cos(player.heading) * 10,
    );
  }

  return { draw, drawStill, setCamera, snapCamera, track, addCar, scene, camera, puff };
}

/** The minimap: the circuit outline, the finish line and one dot per car. */
export function drawMinimap(canvas, track, states, playerIndex) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  const pts = track.table.map((e) => e.pos);
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const p of pts) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minZ = Math.min(minZ, p.z);
    maxZ = Math.max(maxZ, p.z);
  }
  const scale = Math.min((w - 24) / (maxX - minX), (h - 24) / (maxZ - minZ));
  const ox = (w - (maxX - minX) * scale) / 2 - minX * scale;
  const oy = (h - (maxZ - minZ) * scale) / 2 - minZ * scale;
  const X = (x) => x * scale + ox;
  const Z = (z) => z * scale + oy;
  ctx.beginPath();
  pts.forEach((p, i) => {
    if (i === 0) ctx.moveTo(X(p.x), Z(p.z));
    else ctx.lineTo(X(p.x), Z(p.z));
  });
  ctx.closePath();
  ctx.strokeStyle = 'rgba(255, 246, 232, 0.85)';
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.strokeStyle = '#33363d';
  ctx.lineWidth = 4;
  ctx.stroke();
  // Finish line tick.
  const s = track.table[0].pos;
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath();
  ctx.arc(X(s.x), Z(s.z), 5, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < states.length; i += 1) {
    const st = states[i];
    ctx.fillStyle = i === playerIndex ? '#ff5a3c' : '#ffffff';
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(X(st.x), Z(st.z), i === playerIndex ? 7 : 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  void TRACK;
}
