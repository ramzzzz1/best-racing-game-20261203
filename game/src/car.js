// A race car built from boxes, cylinders and a spoiler — no model files.
// Glossy metallic paint reflects the golden-hour environment map, so each driver
// reads apart by silhouette and colour at a glance.
import * as THREE from 'three';
import { glowTexture } from './track.js';

function box(w, h, d, color, metalness = 0.85, roughness = 0.28) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color, metalness, roughness, envMapIntensity: 1.4 }),
  );
  mesh.castShadow = true;
  return mesh;
}

/**
 * Build one car. `driver` carries paint/accent colours. Returns the group plus
 * handles the loop needs: spinning wheels, the brake-light glow and the exhaust.
 * Forward is -Z in the car's local space... actually +Z is the nose here: the
 * group's rotation.y = heading, with heading 0 pointing along +Z of the world
 * when the car faces the track tangent (see physics: heading measured from +Z).
 */
export function buildCar(driver, envMap) {
  const car = new THREE.Group();
  const paint = driver.color;
  const accent = new THREE.Color(driver.accent).getHex();

  // Low, wide body with a tapered nose.
  const body = box(2.0, 0.55, 4.4, paint);
  body.position.y = 0.55;
  car.add(body);
  const nose = box(1.7, 0.34, 1.1, paint);
  nose.position.set(0, 0.48, 2.35);
  car.add(nose);
  // Cabin: dark glass canopy.
  const cabin = box(1.5, 0.5, 1.9, 0x14161f, 0.9, 0.12);
  cabin.position.set(0, 1.05, -0.35);
  car.add(cabin);
  // Racing stripe down the centre.
  const stripe = box(0.5, 0.06, 4.42, accent, 0.4, 0.4);
  stripe.position.set(0, 0.84, 0);
  car.add(stripe);
  // Rear wing on two struts.
  const wing = box(2.1, 0.1, 0.55, 0x14161f, 0.7, 0.35);
  wing.position.set(0, 1.25, -2.05);
  car.add(wing);
  for (const side of [-0.8, 0.8]) {
    const strut = box(0.12, 0.4, 0.3, 0x14161f, 0.7, 0.35);
    strut.position.set(side, 1.0, -2.05);
    car.add(strut);
  }
  // Front splitter and side skirts.
  const splitter = box(2.0, 0.12, 0.5, 0x14161f, 0.7, 0.4);
  splitter.position.set(0, 0.32, 2.7);
  car.add(splitter);

  // Wheels: dark cylinders with a bright hub disc, turning with speed.
  const wheelGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.32, 18);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x0c0d10, roughness: 0.9, metalness: 0.2 });
  const hubGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.34, 12);
  const hubMat = new THREE.MeshStandardMaterial({ color: accent, roughness: 0.3, metalness: 0.9 });
  const wheels = [];
  const wheelSpots = [[-0.95, 1.45], [0.95, 1.45], [-0.95, -1.45], [0.95, -1.45]];
  for (const [x, z] of wheelSpots) {
    const wheel = new THREE.Group();
    const tyre = new THREE.Mesh(wheelGeo, wheelMat);
    tyre.rotation.z = Math.PI / 2;
    tyre.castShadow = true;
    const hub = new THREE.Mesh(hubGeo, hubMat);
    hub.rotation.z = Math.PI / 2;
    wheel.add(tyre, hub);
    wheel.position.set(x, 0.38, z);
    car.add(wheel);
    wheels.push(wheel);
  }

  // Headlights: small bright lenses at the nose.
  const lightMat = new THREE.MeshStandardMaterial({ color: 0xfff2c0, emissive: 0xffe9a0, emissiveIntensity: 0.9, roughness: 0.2 });
  for (const side of [-0.62, 0.62]) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.08), lightMat);
    lamp.position.set(side, 0.55, 2.92);
    car.add(lamp);
  }

  // Brake lights: a red bar plus a glow sprite whose opacity follows braking.
  const brakeMat = new THREE.MeshStandardMaterial({ color: 0xff2020, emissive: 0xff1010, emissiveIntensity: 0.6, roughness: 0.3 });
  const brakeBar = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.16, 0.08), brakeMat);
  brakeBar.position.set(0, 0.72, -2.22);
  car.add(brakeBar);
  const brakeGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(), color: 0xff2a1a, transparent: true, opacity: 0, depthWrite: false,
  }));
  brakeGlow.scale.set(3.2, 1.1, 1);
  brakeGlow.position.set(0, 0.72, -2.4);
  car.add(brakeGlow);

  // A warm under-glow so the car sits in the sunset light, not in a black hole.
  const underGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(), color: 0xff9a3c, transparent: true, opacity: 0.16, depthWrite: false,
  }));
  underGlow.scale.set(5.4, 3.4, 1);
  underGlow.position.set(0, 0.12, 0);
  underGlow.material.rotation = Math.PI / 2;
  car.add(underGlow);

  car.traverse((obj) => {
    if (obj.isMesh && obj.material && 'envMap' in obj.material) obj.material.envMap = envMap;
  });
  return { group: car, wheels, brakeGlow, brakeMat };
}
