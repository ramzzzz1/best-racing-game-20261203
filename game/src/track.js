// Sunset Ring: the closed circuit and everything that stands on it.
// The track is a Catmull-Rom loop sampled into a lookup table (position, tangent,
// curvature and arc length per sample); the road, curbs, rails, trees, stands and
// the finish gantry are all generated at run time from that one curve — no assets.
import * as THREE from 'three';
import { TRACK, PALETTE } from './config.js';
import { createRandom } from './random.js';

const SAMPLES = TRACK.samples;

/** A canvas texture painted once at boot: asphalt, edge lines and centre dashes. */
function roadTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#33363d';
  ctx.fillRect(0, 0, 256, 256);
  const rng = createRandom(7);
  for (let i = 0; i < 2600; i += 1) {
    const shade = 38 + Math.floor(rng.next() * 26);
    ctx.fillStyle = `rgb(${shade},${shade + 3},${shade + 8})`;
    ctx.fillRect(rng.next() * 256, rng.next() * 256, 2, 2);
  }
  // Edge lines.
  ctx.fillStyle = '#e8e4da';
  ctx.fillRect(4, 0, 5, 256);
  ctx.fillRect(247, 0, 5, 256);
  // Centre dashes, amber like a sunset road.
  ctx.fillStyle = '#ffc93e';
  ctx.fillRect(125, 20, 6, 88);
  ctx.fillRect(125, 148, 6, 88);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function curbTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 16;
  const ctx = canvas.getContext('2d');
  for (let i = 0; i < 8; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#d8443c' : '#f2ede2';
    ctx.fillRect(i * 16, 0, 16, 16);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function checkerTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  for (let x = 0; x < 16; x += 1) {
    for (let y = 0; y < 4; y += 1) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#111111' : '#ffffff';
      ctx.fillRect(x * 8, y * 8, 8, 8);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function textTexture(text, font, color, bg) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (bg) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 128);
  }
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text, 256, 66);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** A soft radial blob, used for tyre smoke and for the glow around lights and the sun. */
export function glowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.4, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** A ribbon mesh following the curve at a lateral offset, used for road and curbs. */
function ribbon(curve, samples, offset, width, y, material, vRepeat) {
  const positions = new Float32Array(samples * 2 * 3);
  const uvs = new Float32Array(samples * 2 * 2);
  const indices = [];
  for (let i = 0; i < samples; i += 1) {
    const t = i / samples;
    const p = curve.getPointAt(t);
    const tan = curve.getTangentAt(t);
    const left = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
    const a = p.clone().addScaledVector(left, offset - width / 2);
    const b = p.clone().addScaledVector(left, offset + width / 2);
    positions.set([a.x, y, a.z, b.x, y, b.z], i * 6);
    uvs.set([0, t * vRepeat, 1, t * vRepeat], i * 4);
    const next = (i + 1) % samples;
    indices.push(i * 2, next * 2, i * 2 + 1, next * 2, next * 2 + 1, i * 2 + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, material);
}

export function createTrack(scene, rng) {
  const pts = TRACK.points.map(([x, z]) => new THREE.Vector3(x, 0, z));
  const curve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.6);
  const length = curve.getLength();

  // Lookup table: one entry per sample, with position, tangent, curvature, arc length.
  const table = [];
  let prev = curve.getPointAt(0);
  let arc = 0;
  for (let i = 0; i < SAMPLES; i += 1) {
    const t = i / SAMPLES;
    const pos = curve.getPointAt(t);
    const tan = curve.getTangentAt(t).setY(0).normalize();
    if (i > 0) arc += pos.distanceTo(prev);
    prev = pos;
    const ahead = curve.getPointAt(((i + 6) % SAMPLES) / SAMPLES);
    const behind = curve.getPointAt(((i - 6 + SAMPLES) % SAMPLES) / SAMPLES);
    const t2 = ahead.clone().sub(behind).setY(0).normalize();
    const turn = Math.atan2(t2.x * tan.z - t2.z * tan.x, t2.x * tan.x + t2.z * tan.z);
    table.push({ pos, tan, arc, turn });
  }
  const totalLength = arc + table[0].pos.distanceTo(prev);

  /** Nearest sample index to a world position, searched around a hint index. */
  function nearestIndex(x, z, hint) {
    let best = hint;
    let bestD = Infinity;
    for (let k = -80; k <= 80; k += 1) {
      const i = (((hint + k) % SAMPLES) + SAMPLES) % SAMPLES;
      const p = table[i].pos;
      const dx = p.x - x;
      const dz = p.z - z;
      const d = dx * dx + dz * dz;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  /** Track-frame lookup: arc position, lateral offset and tangent at a sample. */
  function frameAt(index) {
    const entry = table[((index % SAMPLES) + SAMPLES) % SAMPLES];
    return entry;
  }

  // ---- ground: a big warm meadow, dry near the track, green further out ----
  const groundCanvas = document.createElement('canvas');
  groundCanvas.width = 512;
  groundCanvas.height = 512;
  {
    const ctx = groundCanvas.getContext('2d');
    ctx.fillStyle = '#4d7a3a';
    ctx.fillRect(0, 0, 512, 512);
    const g = createRandom(11);
    for (let i = 0; i < 9000; i += 1) {
      const shade = g.next();
      ctx.fillStyle = shade < 0.5 ? 'rgba(122,110,55,0.25)' : 'rgba(38,90,40,0.3)';
      ctx.fillRect(g.next() * 512, g.next() * 512, 3, 3);
    }
  }
  const groundTex = new THREE.CanvasTexture(groundCanvas);
  groundTex.wrapS = THREE.RepeatWrapping;
  groundTex.wrapT = THREE.RepeatWrapping;
  groundTex.repeat.set(24, 24);
  groundTex.colorSpace = THREE.SRGBColorSpace;
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(700, 48),
    new THREE.MeshStandardMaterial({ map: groundTex, roughness: 1, metalness: 0 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.08;
  ground.receiveShadow = true;
  scene.add(ground);

  // ---- road, curbs and guardrails ----
  // The ribbon's winding faces down, so the road reads from above on both sides.
  const roadMat = new THREE.MeshStandardMaterial({ map: roadTexture(), roughness: 0.92, metalness: 0, side: THREE.DoubleSide });
  const road = ribbon(curve, SAMPLES, 0, TRACK.halfWidth * 2, 0, roadMat, Math.round(totalLength / 14));
  road.receiveShadow = true;
  scene.add(road);

  const curbMat = new THREE.MeshStandardMaterial({ map: curbTexture(), roughness: 0.8, metalness: 0, side: THREE.DoubleSide });
  const curbL = ribbon(curve, SAMPLES, -TRACK.halfWidth - TRACK.curbWidth / 2, TRACK.curbWidth, 0.02, curbMat, Math.round(totalLength / 4));
  const curbR = ribbon(curve, SAMPLES, TRACK.halfWidth + TRACK.curbWidth / 2, TRACK.curbWidth, 0.02, curbMat, Math.round(totalLength / 4));
  scene.add(curbL, curbR);

  // Guardrail: a low white wall with a red top stripe, both sides, following the curve.
  const railMat = new THREE.MeshStandardMaterial({ color: 0xe8e4da, roughness: 0.6, metalness: 0.1, side: THREE.DoubleSide });
  const railTopMat = new THREE.MeshStandardMaterial({ color: 0xc93a32, roughness: 0.6, metalness: 0.1, side: THREE.DoubleSide });
  for (const side of [-1, 1]) {
    const off = side * (TRACK.halfWidth + TRACK.curbWidth + 0.9);
    // A vertical strip following the curve: bottom edge on the grass, top at 1.05 m.
    const geo = new THREE.BufferGeometry();
    const verts = new Float32Array(SAMPLES * 2 * 3);
    const idx = [];
    for (let i = 0; i < SAMPLES; i += 1) {
      const t = i / SAMPLES;
      const p = curve.getPointAt(t);
      const tan = curve.getTangentAt(t);
      const left = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
      const c = p.clone().addScaledVector(left, off);
      verts.set([c.x, 0.05, c.z, c.x, 1.05, c.z], i * 6);
      const next = (i + 1) % SAMPLES;
      idx.push(i * 2, next * 2, i * 2 + 1, next * 2, next * 2 + 1, i * 2 + 1);
    }
    geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const wallMesh = new THREE.Mesh(geo, railMat);
    scene.add(wallMesh);
    const stripe = ribbon(curve, SAMPLES, off, 0.4, 1.06, railTopMat, 1);
    scene.add(stripe);
  }

  // ---- trees: cones and trunks, seeded, kept clear of the road ----
  const trunkGeo = new THREE.CylinderGeometry(0.35, 0.5, 2.4, 6);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5a3d24, roughness: 1 });
  const leafGeo = new THREE.ConeGeometry(2.6, 7, 7);
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x2f5d2a, roughness: 1 });
  const leafMat2 = new THREE.MeshStandardMaterial({ color: 0x6b7a2e, roughness: 1 });
  const treeGroup = new THREE.Group();
  let placed = 0;
  let tries = 0;
  while (placed < 150 && tries < 3000) {
    tries += 1;
    const x = rng.range(-330, 330);
    const z = rng.range(-330, 330);
    const idx = nearestIndex(x, z, 0);
    const p = table[idx].pos;
    if (Math.hypot(p.x - x, p.z - z) < 16) continue;
    const s = rng.range(0.8, 1.6);
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.set(x, 1.2 * s, z);
    trunk.scale.setScalar(s);
    const leaves = new THREE.Mesh(leafGeo, rng.next() < 0.5 ? leafMat : leafMat2);
    leaves.position.set(x, (2.4 + 3.2) * s, z);
    leaves.scale.setScalar(s);
    leaves.rotation.y = rng.next() * Math.PI;
    treeGroup.add(trunk, leaves);
    placed += 1;
  }
  scene.add(treeGroup);

  // ---- grandstands near the start straight ----
  const standColors = [0xff5a3c, 0xffc93e, 0x2f7bff];
  for (let s = 0; s < 3; s += 1) {
    const base = table[Math.floor((s * 60 + 40) % SAMPLES)];
    const left = new THREE.Vector3(-base.tan.z, 0, base.tan.x);
    const centre = base.pos.clone().addScaledVector(left, 26 + s * 4);
    const stand = new THREE.Group();
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x3a3f4a, roughness: 0.8 });
    for (let row = 0; row < 5; row += 1) {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(26, 1.1, 2.2), frameMat);
      bench.position.set(0, 1 + row * 1.4, -row * 2.0);
      stand.add(bench);
      for (let seat = 0; seat < 12; seat += 1) {
        const dot = new THREE.Mesh(
          new THREE.BoxGeometry(1.4, 0.9, 1.2),
          new THREE.MeshStandardMaterial({ color: standColors[(seat + row) % 3], roughness: 0.7 }),
        );
        dot.position.set(-11 + seat * 2, 1.9 + row * 1.4, -row * 2.0);
        stand.add(dot);
      }
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(28, 0.5, 12), new THREE.MeshStandardMaterial({ color: 0xd8d2c4, roughness: 0.6 }));
    roof.position.set(0, 9.4, -4);
    roof.rotation.x = 0.18;
    stand.add(roof);
    stand.position.copy(centre);
    stand.position.y = 0;
    stand.rotation.y = Math.atan2(base.tan.x, base.tan.z);
    scene.add(stand);
  }

  // ---- finish gantry: checkered beam, FINISH board and neon glow ----
  const start = table[0];
  const startLeft = new THREE.Vector3(-start.tan.z, 0, start.tan.x);
  const gantry = new THREE.Group();
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x22242c, roughness: 0.5, metalness: 0.6 });
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.2, 9, 1.2), pillarMat);
    pillar.position.set(side * (TRACK.halfWidth + 1.6), 4.5, 0);
    gantry.add(pillar);
  }
  const checkerMat = new THREE.MeshStandardMaterial({ map: checkerTexture(), roughness: 0.6 });
  const beam = new THREE.Mesh(new THREE.BoxGeometry((TRACK.halfWidth + 1.6) * 2 + 1.2, 1.6, 1.4), checkerMat);
  beam.position.y = 8.2;
  gantry.add(beam);
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(11, 2.75),
    new THREE.MeshBasicMaterial({ map: textTexture('FINISH', '900 84px "Trebuchet MS", sans-serif', '#ffd23e', '#14101f'), transparent: false }),
  );
  board.position.set(0, 6.2, 0.75);
  gantry.add(board);
  const boardBack = board.clone();
  boardBack.rotation.y = Math.PI;
  boardBack.position.z = -0.75;
  gantry.add(boardBack);
  // Neon glow strips under the beam.
  const glowTex = glowTexture();
  const glowMat = new THREE.SpriteMaterial({ map: glowTex, color: 0xff9a3c, transparent: true, opacity: 0.55, depthWrite: false });
  const glow = new THREE.Sprite(glowMat);
  glow.scale.set(26, 3.2, 1);
  glow.position.y = 7.2;
  gantry.add(glow);
  gantry.position.copy(start.pos);
  gantry.rotation.y = Math.atan2(start.tan.x, start.tan.z);
  scene.add(gantry);

  // Start-line paint on the asphalt.
  const lineMat = new THREE.MeshBasicMaterial({ map: checkerTexture(), transparent: false });
  const startLine = new THREE.Mesh(new THREE.PlaneGeometry(TRACK.halfWidth * 2, 1.6), lineMat);
  startLine.rotation.x = -Math.PI / 2;
  startLine.rotation.z = Math.atan2(start.tan.x, start.tan.z);
  startLine.position.copy(start.pos);
  startLine.position.y = 0.03;
  scene.add(startLine);

  return {
    curve,
    table,
    totalLength,
    nearestIndex,
    frameAt,
    startIndex: 0,
    startPos: start.pos.clone(),
    startTangent: start.tan.clone(),
  };
}

/** Golden-hour sky dome + sun + a procedural environment map for glossy paint. */
export function createSky(scene, renderer) {
  const skyGeo = new THREE.SphereGeometry(900, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color(PALETTE.skyTop) },
      mid: { value: new THREE.Color(PALETTE.skyMid) },
      horizon: { value: new THREE.Color(PALETTE.skyHorizon) },
      sunDir: { value: new THREE.Vector3(-0.55, 0.28, -0.78).normalize() },
      sunColor: { value: new THREE.Color(PALETTE.sun) },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec3 vDir;
      uniform vec3 top; uniform vec3 mid; uniform vec3 horizon;
      uniform vec3 sunDir; uniform vec3 sunColor;
      void main() {
        float h = clamp(vDir.y, -0.08, 1.0);
        vec3 col = mix(horizon, mid, smoothstep(0.0, 0.22, h));
        col = mix(col, top, smoothstep(0.18, 0.65, h));
        float s = max(dot(normalize(vDir), sunDir), 0.0);
        col += sunColor * (pow(s, 220.0) * 1.4 + pow(s, 18.0) * 0.55 + pow(s, 4.0) * 0.18);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(skyGeo, skyMat);
  scene.add(sky);

  // Distant sun glow sprite, low on the horizon.
  const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(), color: 0xffe9a8, transparent: true, opacity: 0.9, depthWrite: false, fog: false,
  }));
  sunSprite.scale.set(220, 220, 1);
  sunSprite.position.set(-480, 120, -680);
  scene.add(sunSprite);

  // Procedural environment: six gradient faces with a warm sun blob, so the cars'
  // metallic paint has something golden to reflect. Built from canvases, no files.
  const faces = [];
  for (let f = 0; f < 6; f += 1) {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 64);
    if (f === 2) {
      grad.addColorStop(0, '#2b3a6e');
      grad.addColorStop(1, '#e86a8a');
    } else if (f === 3) {
      grad.addColorStop(0, '#4d7a3a');
      grad.addColorStop(1, '#2c4a22');
    } else {
      grad.addColorStop(0, '#e86a8a');
      grad.addColorStop(0.55, '#ffb347');
      grad.addColorStop(1, '#7a5a34');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    if (f === 0 || f === 1) {
      ctx.fillStyle = 'rgba(255, 240, 190, 0.9)';
      ctx.beginPath();
      ctx.arc(f === 0 ? 18 : 46, 26, 9, 0, Math.PI * 2);
      ctx.fill();
    }
    faces.push(canvas);
  }
  const envMap = new THREE.CubeTexture(faces);
  envMap.needsUpdate = true;
  envMap.colorSpace = THREE.SRGBColorSpace;
  scene.environment = envMap;

  const sun = new THREE.DirectionalLight(0xffd9a0, 2.6);
  sun.position.set(-180, 140, -260);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -160;
  sun.shadow.camera.right = 160;
  sun.shadow.camera.top = 160;
  sun.shadow.camera.bottom = -160;
  sun.shadow.camera.far = 900;
  scene.add(sun);
  scene.add(new THREE.HemisphereLight(0xffc98a, 0x3a4a2a, 0.9));
  scene.fog = new THREE.FogExp2(new THREE.Color(PALETTE.fog).getHex(), 0.00075);
  return { sun };
}
