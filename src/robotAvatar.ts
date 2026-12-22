import * as THREE from 'three';
import { disposeGeometries } from './disposeGeometries';
import { mergeChildMeshesByMaterial } from './mergeMeshes';
import { WeaponId } from './types';
import { buildWeaponMesh } from './weaponModels';
import { WEAPON_ORDER } from './weapons';

export interface CyberRobotRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  thrusterFlames: THREE.Mesh[];
  weaponMeshes: Record<WeaponId, THREE.Group>;
  setWeapon: (id: WeaponId) => void;
  animate: (dt: number, vel: THREE.Vector3, isSliding: boolean, pitch: number) => void;
  dispose: () => void;
}

function box(
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  rx = 0,
  ry = 0,
  rz = 0
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  return m;
}

function cyl(
  rTop: number,
  rBot: number,
  len: number,
  segs: number,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  rx = 0,
  ry = 0,
  rz = 0
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, len, segs), mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  return m;
}

/**
 * Builds an articulated, neon-glow futuristic Cyber-Robot avatar in Three.js.
 * Easy to customize: colors, armor plates, visor, jetpack thrusters, and real 3D weapon grip.
 */
export function buildCyberRobotAvatar(colorHex: string): CyberRobotRig {
  const accentNum = parseInt(colorHex.replace('#', ''), 16);

  const armorDark = new THREE.MeshStandardMaterial({
    color: 0x151b2b,
    roughness: 0.42,
    metalness: 0.62,
    flatShading: true,
  });
  const armorMid = new THREE.MeshStandardMaterial({
    color: 0x3b4866,
    roughness: 0.34,
    metalness: 0.72,
    flatShading: true,
  });
  const armorLight = new THREE.MeshStandardMaterial({
    color: 0xb8c7e6,
    roughness: 0.25,
    metalness: 0.82,
    flatShading: true,
  });
  const jointMat = new THREE.MeshStandardMaterial({
    color: 0x0d111c,
    roughness: 0.65,
    metalness: 0.3,
    flatShading: true,
  });
  const neonMat = new THREE.MeshStandardMaterial({
    color: accentNum,
    emissive: accentNum,
    emissiveIntensity: 1.7,
    roughness: 0.15,
    metalness: 0.1,
  });
  const coreWhite = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const flameMat = new THREE.MeshBasicMaterial({
    color: accentNum,
    transparent: true,
    opacity: 0.85,
  });

  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // === TORSO & CHEST ARMOR ===
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.14, 0);
  bodyPivot.add(torsoGroup);

  // Sculpted upper chest + tapered waist + pelvis
  torsoGroup.add(box(0.5, 0.42, 0.3, armorDark, 0, 0.14, 0));
  torsoGroup.add(box(0.54, 0.22, 0.33, armorLight, 0, 0.22, -0.02));
  torsoGroup.add(box(0.36, 0.24, 0.24, armorMid, 0, -0.14, 0));
  torsoGroup.add(box(0.42, 0.14, 0.26, armorDark, 0, -0.28, 0));

  // Glowing Chest Reactor Core (diamond)
  const coreOuter = box(0.14, 0.14, 0.05, neonMat, 0, 0.2, -0.175, 0, 0, Math.PI / 4);
  const coreInner = box(0.065, 0.065, 0.06, coreWhite, 0, 0.2, -0.178, 0, 0, Math.PI / 4);
  torsoGroup.add(coreOuter, coreInner);

  // Neck collar
  torsoGroup.add(cyl(0.1, 0.13, 0.12, 6, jointMat, 0, 0.39, 0));

  // Twin-thruster Cyber Jetpack on back
  torsoGroup.add(box(0.36, 0.36, 0.16, armorMid, 0, 0.16, 0.21));
  torsoGroup.add(box(0.28, 0.06, 0.19, neonMat, 0, 0.26, 0.21));
  torsoGroup.add(cyl(0.055, 0.075, 0.14, 6, armorDark, -0.11, -0.04, 0.23, 0.18));
  torsoGroup.add(cyl(0.055, 0.075, 0.14, 6, armorDark, 0.11, -0.04, 0.23, 0.18));

  // As chamas entram depois: elas animam separadas.
  mergeChildMeshesByMaterial(torsoGroup);

  const flameGeo = new THREE.ConeGeometry(0.058, 0.24, 6);
  const flameL = new THREE.Mesh(flameGeo, flameMat);
  flameL.rotation.x = Math.PI + 0.18;
  flameL.position.set(-0.11, -0.2, 0.26);
  const flameR = flameL.clone();
  flameR.position.x = 0.11;
  torsoGroup.add(flameL, flameR);
  const thrusterFlames = [flameL, flameR];

  // === CYBER HELMET / HEAD ===
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.68, 0);
  bodyPivot.add(headGroup);

  // Angular mecha helmet
  headGroup.add(box(0.32, 0.3, 0.34, armorDark, 0, 0.04, 0.01));
  headGroup.add(box(0.28, 0.12, 0.37, armorLight, 0, 0.15, 0));
  headGroup.add(box(0.22, 0.08, 0.26, armorMid, 0, -0.09, -0.02));
  // Glowing wrap-around cyber visor
  headGroup.add(box(0.34, 0.09, 0.2, neonMat, 0, 0.045, -0.11));
  headGroup.add(box(0.26, 0.032, 0.21, coreWhite, 0, 0.045, -0.118));
  // Twin swept cyber antennae / ear fins
  headGroup.add(box(0.04, 0.18, 0.08, armorLight, -0.185, 0.14, 0.06, -0.35));
  headGroup.add(box(0.04, 0.18, 0.08, armorLight, 0.185, 0.14, 0.06, -0.35));
  headGroup.add(box(0.048, 0.07, 0.03, neonMat, -0.185, 0.21, 0.09, -0.35));
  headGroup.add(box(0.048, 0.07, 0.03, neonMat, 0.185, 0.21, 0.09, -0.35));

  // === LEFT ARM ===
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.34, 0.36, 0);
  bodyPivot.add(leftArm);
  // Shoulder pauldron
  leftArm.add(box(0.18, 0.16, 0.22, armorLight, -0.03, 0.02, 0, 0, 0, 0.18));
  leftArm.add(box(0.19, 0.035, 0.18, neonMat, -0.03, 0.07, 0, 0, 0, 0.18));
  // Upper & lower arm
  leftArm.add(box(0.12, 0.26, 0.13, armorDark, -0.02, -0.16, 0));
  leftArm.add(cyl(0.06, 0.06, 0.08, 6, neonMat, -0.02, -0.3, 0, 0, 0, Math.PI / 2));
  leftArm.add(box(0.13, 0.26, 0.14, armorMid, -0.02, -0.44, -0.04, 0.22));

  // === RIGHT ARM (Holds real 3D futuristic weapon!) ===
  const rightArm = new THREE.Group();
  rightArm.position.set(0.34, 0.36, 0);
  bodyPivot.add(rightArm);
  // Shoulder pauldron
  rightArm.add(box(0.18, 0.16, 0.22, armorLight, 0.03, 0.02, 0, 0, 0, -0.18));
  rightArm.add(box(0.19, 0.035, 0.18, neonMat, 0.03, 0.07, 0, 0, 0, -0.18));
  // Aiming arm extended forward
  rightArm.add(box(0.12, 0.24, 0.13, armorDark, 0.02, -0.14, -0.06, 0.48));
  rightArm.add(box(0.13, 0.24, 0.14, armorMid, 0.02, -0.26, -0.22, 1.35));

  const weaponAnchor = new THREE.Group();
  weaponAnchor.position.set(0.02, -0.24, -0.44);
  weaponAnchor.scale.setScalar(1.05);
  const weaponMeshes = {} as Record<WeaponId, THREE.Group>;
  for (const id of WEAPON_ORDER) {
    const wm = buildWeaponMesh(id, 'avatar');
    wm.visible = id === 'revolver';
    weaponAnchor.add(wm);
    weaponMeshes[id] = wm;
  }

  // === ARTICULATED LEGS ===
  function buildLeg(sideX: number): THREE.Group {
    const leg = new THREE.Group();
    leg.position.set(sideX, -0.18, 0);
    // Thigh
    leg.add(box(0.17, 0.34, 0.2, armorDark, 0, -0.18, 0));
    leg.add(box(0.18, 0.12, 0.21, armorLight, 0, -0.12, -0.01));
    // Glowing knee joint
    leg.add(box(0.16, 0.08, 0.19, neonMat, 0, -0.38, -0.02));
    // Armored shin + boost boot
    leg.add(box(0.15, 0.34, 0.18, armorMid, 0, -0.58, 0.02));
    leg.add(box(0.18, 0.12, 0.28, armorDark, 0, -0.76, -0.04));
    leg.add(box(0.19, 0.035, 0.26, neonMat, 0, -0.81, -0.04));
    return leg;
  }

  const leftLeg = buildLeg(-0.15);
  const rightLeg = buildLeg(0.15);
  bodyPivot.add(leftLeg, rightLeg);
  [headGroup, leftArm, rightArm, leftLeg, rightLeg].forEach(mergeChildMeshesByMaterial);
  rightArm.add(weaponAnchor);

  let stridePhase = 0;

  const setWeapon = (id: WeaponId): void => {
    for (const wId of WEAPON_ORDER) {
      weaponMeshes[wId].visible = wId === id;
    }
  };

  const animate = (dt: number, vel: THREE.Vector3, isSliding: boolean, pitch: number): void => {
    const horizSpeed = Math.hypot(vel.x, vel.z);
    const airborne = Math.abs(vel.y) > 1.8;
    const smooth = 1 - Math.exp(-14 * dt);

    headGroup.rotation.x = THREE.MathUtils.lerp(headGroup.rotation.x, pitch * 0.85, smooth);
    rightArm.rotation.x = THREE.MathUtils.lerp(rightArm.rotation.x, pitch * 0.75, smooth);

    if (isSliding) {
      bodyPivot.position.y = THREE.MathUtils.lerp(bodyPivot.position.y, -0.34, smooth);
      bodyPivot.rotation.x = THREE.MathUtils.lerp(bodyPivot.rotation.x, 0.42, smooth);
      leftLeg.rotation.x = THREE.MathUtils.lerp(leftLeg.rotation.x, -0.95, smooth);
      rightLeg.rotation.x = THREE.MathUtils.lerp(rightLeg.rotation.x, 0.45, smooth);
      leftArm.rotation.x = THREE.MathUtils.lerp(leftArm.rotation.x, 0.55, smooth);
    } else if (airborne) {
      bodyPivot.position.y = THREE.MathUtils.lerp(bodyPivot.position.y, 0.02, smooth);
      bodyPivot.rotation.x = THREE.MathUtils.lerp(bodyPivot.rotation.x, -0.12, smooth);
      leftLeg.rotation.x = THREE.MathUtils.lerp(leftLeg.rotation.x, 0.38, smooth);
      rightLeg.rotation.x = THREE.MathUtils.lerp(rightLeg.rotation.x, -0.25, smooth);
      leftArm.rotation.x = THREE.MathUtils.lerp(leftArm.rotation.x, -0.35, smooth);
    } else if (horizSpeed > 0.8) {
      stridePhase += dt * Math.min(18, 6 + horizSpeed * 0.85);
      const swing = Math.sin(stridePhase) * Math.min(0.75, 0.25 + horizSpeed * 0.045);
      bodyPivot.position.y = THREE.MathUtils.lerp(
        bodyPivot.position.y,
        Math.abs(Math.cos(stridePhase)) * 0.05,
        smooth
      );
      bodyPivot.rotation.x = THREE.MathUtils.lerp(bodyPivot.rotation.x, -0.08, smooth);
      leftLeg.rotation.x = THREE.MathUtils.lerp(leftLeg.rotation.x, swing, smooth);
      rightLeg.rotation.x = THREE.MathUtils.lerp(rightLeg.rotation.x, -swing, smooth);
      leftArm.rotation.x = THREE.MathUtils.lerp(leftArm.rotation.x, -swing * 0.8, smooth);
    } else {
      bodyPivot.position.y = THREE.MathUtils.lerp(bodyPivot.position.y, 0, smooth);
      bodyPivot.rotation.x = THREE.MathUtils.lerp(bodyPivot.rotation.x, 0, smooth);
      leftLeg.rotation.x = THREE.MathUtils.lerp(leftLeg.rotation.x, 0, smooth);
      rightLeg.rotation.x = THREE.MathUtils.lerp(rightLeg.rotation.x, 0, smooth);
      leftArm.rotation.x = THREE.MathUtils.lerp(leftArm.rotation.x, 0, smooth);
    }

    // Jetpack thruster flare scales with speed / airborne flight
    const thrust = airborne || horizSpeed > 11 ? 0.9 + Math.random() * 0.65 : 0.3 + Math.random() * 0.15;
    for (const f of thrusterFlames) {
      f.scale.set(1, thrust, 1);
    }
  };

  const dispose = (): void => {
    // As armas saem antes: as geometrias delas são compartilhadas.
    weaponAnchor.removeFromParent();
    disposeGeometries(root);
    [armorDark, armorMid, armorLight, jointMat, neonMat, coreWhite, flameMat].forEach((material) =>
      material.dispose()
    );
  };

  return {
    root,
    bodyPivot,
    headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    thrusterFlames,
    weaponMeshes,
    setWeapon,
    animate,
    dispose,
  };
}
