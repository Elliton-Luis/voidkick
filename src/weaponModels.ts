import * as THREE from 'three';
import { mergeChildMeshesByMaterial } from './mergeMeshes';
import { WeaponId } from './types';

interface WeaponMaterials {
  obsidian: THREE.MeshStandardMaterial;
  gunmetal: THREE.MeshStandardMaterial;
  titanium: THREE.MeshStandardMaterial;
  grip: THREE.MeshStandardMaterial;
  glow: THREE.MeshStandardMaterial;
  core: THREE.MeshBasicMaterial;
}

function createMaterials(accentHex: number): WeaponMaterials {
  return {
    obsidian: new THREE.MeshStandardMaterial({
      color: 0x161c2b,
      roughness: 0.42,
      metalness: 0.55,
      flatShading: true,
    }),
    gunmetal: new THREE.MeshStandardMaterial({
      color: 0x4b5978,
      roughness: 0.3,
      metalness: 0.72,
      flatShading: true,
    }),
    titanium: new THREE.MeshStandardMaterial({
      color: 0xb7c6e4,
      roughness: 0.22,
      metalness: 0.85,
      flatShading: true,
    }),
    grip: new THREE.MeshStandardMaterial({
      color: 0x0f131f,
      roughness: 0.78,
      metalness: 0.15,
      flatShading: true,
    }),
    glow: new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: accentHex,
      emissiveIntensity: 1.6,
      roughness: 0.15,
      metalness: 0.1,
    }),
    core: new THREE.MeshBasicMaterial({
      color: 0xffffff,
    }),
  };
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
  rx = Math.PI / 2,
  ry = 0,
  rz = 0
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, len, segs), mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  return m;
}

/**
 * 1. RAIL SNIPER (Violet #d946ef)
 * Twin electromagnetic railgun prongs, glowing plasma core, floating holo-scope, skeletonized stock.
 */
function buildSniper(): THREE.Group {
  const g = new THREE.Group();
  const m = createMaterials(0xd946ef);

  // Main receiver & chamfered upper shroud
  g.add(box(0.088, 0.115, 0.42, m.obsidian, 0, 0.01, 0.04));
  g.add(box(0.07, 0.036, 0.46, m.gunmetal, 0, 0.072, 0.0));
  g.add(box(0.094, 0.024, 0.28, m.titanium, 0, 0.038, 0.03));

  // Skeletonized rear stock
  g.add(box(0.056, 0.032, 0.26, m.obsidian, 0, 0.042, 0.36));
  g.add(box(0.046, 0.024, 0.24, m.gunmetal, 0, -0.028, 0.34, 0.22));
  g.add(box(0.062, 0.125, 0.038, m.grip, 0, -0.005, 0.48));
  // Cheek rest
  g.add(box(0.066, 0.024, 0.14, m.grip, 0, 0.066, 0.36));

  // Ergonomic grip + trigger guard + energy mag
  g.add(box(0.058, 0.165, 0.078, m.grip, 0, -0.105, 0.16, 0.32));
  g.add(box(0.026, 0.012, 0.09, m.gunmetal, 0, -0.078, 0.07));
  g.add(box(0.056, 0.12, 0.088, m.gunmetal, 0, -0.085, -0.06, -0.12));
  g.add(box(0.062, 0.024, 0.068, m.glow, 0, -0.095, -0.06, -0.12));

  // Twin electromagnetic railgun barrel prongs (upper + lower split rails)
  g.add(box(0.024, 0.036, 0.66, m.titanium, -0.028, 0.036, -0.44));
  g.add(box(0.024, 0.036, 0.66, m.titanium, 0.028, 0.036, -0.44));
  g.add(box(0.032, 0.026, 0.58, m.obsidian, 0, -0.006, -0.4));

  // Cooling bridges / rail clamps along the barrel
  for (const zPos of [-0.26, -0.45, -0.64]) {
    g.add(box(0.086, 0.058, 0.032, m.gunmetal, 0, 0.022, zPos));
  }
  // Flared railgun muzzle stabilizer
  g.add(box(0.092, 0.075, 0.065, m.obsidian, 0, 0.025, -0.77));
  g.add(box(0.098, 0.018, 0.055, m.glow, 0, 0.025, -0.77));

  // Glowing violet plasma core channel running full length
  g.add(box(0.026, 0.024, 0.68, m.glow, 0, 0.034, -0.42));
  g.add(box(0.012, 0.01, 0.66, m.core, 0, 0.034, -0.42));
  // Side receiver energy strip
  g.add(box(0.096, 0.016, 0.22, m.glow, 0, 0.006, 0.02));

  // Floating holographic long-range scope on cantilevered mounts
  g.add(box(0.028, 0.044, 0.032, m.gunmetal, 0, 0.102, 0.08));
  g.add(box(0.028, 0.044, 0.032, m.gunmetal, 0, 0.102, -0.08));
  g.add(cyl(0.038, 0.032, 0.3, 6, m.obsidian, 0, 0.138, -0.01));
  g.add(cyl(0.042, 0.042, 0.055, 6, m.titanium, 0, 0.138, -0.14));
  g.add(cyl(0.031, 0.031, 0.312, 6, m.glow, 0, 0.138, -0.01));
  g.add(box(0.018, 0.016, 0.16, m.glow, 0, 0.175, -0.01));

  return g;
}

/**
 * 2. HEAVY CYBER REVOLVER (Crimson #ff3355)
 * Angular vented barrel shroud, fluted 6-chamber glowing cylinder, swept hammer, ergonomic grip.
 */
function buildRevolver(): THREE.Group {
  const g = new THREE.Group();
  const m = createMaterials(0xff3355);

  // Sculpted main frame
  g.add(box(0.078, 0.125, 0.25, m.obsidian, 0, 0.0, 0.02));
  g.add(box(0.084, 0.03, 0.22, m.gunmetal, 0, 0.06, 0.01));

  // Heavy octagonal-feel barrel shroud with underlug
  g.add(box(0.068, 0.096, 0.36, m.titanium, 0, 0.038, -0.24));
  g.add(box(0.052, 0.034, 0.32, m.obsidian, 0, -0.018, -0.22));
  g.add(box(0.032, 0.02, 0.35, m.gunmetal, 0, 0.092, -0.24));
  // Recessed barrel bore
  g.add(cyl(0.022, 0.022, 0.04, 8, m.grip, 0, 0.046, -0.415));

  // Glowing crimson side energy rails + front tritium blade sight
  g.add(box(0.074, 0.022, 0.28, m.glow, 0, 0.042, -0.24));
  g.add(box(0.076, 0.008, 0.25, m.core, 0, 0.042, -0.24));
  g.add(box(0.018, 0.028, 0.035, m.glow, 0, 0.106, -0.39));

  // Fluted 6-chamber rotary cylinder with glowing inner core
  g.add(cyl(0.064, 0.064, 0.135, 6, m.gunmetal, 0, 0.024, -0.01));
  g.add(cyl(0.067, 0.067, 0.022, 6, m.titanium, 0, 0.024, -0.068));
  g.add(cyl(0.067, 0.067, 0.022, 6, m.titanium, 0, 0.024, 0.048));
  g.add(cyl(0.066, 0.066, 0.045, 6, m.glow, 0, 0.024, -0.01));

  // Exposed angular hammer
  g.add(box(0.026, 0.052, 0.054, m.titanium, 0, 0.076, 0.145, -0.45));

  // Trigger guard + swept ergonomic grip with side inlays
  g.add(box(0.028, 0.014, 0.11, m.gunmetal, 0, -0.088, 0.01));
  g.add(box(0.028, 0.048, 0.016, m.gunmetal, 0, -0.062, -0.042));
  g.add(box(0.072, 0.195, 0.092, m.grip, 0, -0.118, 0.145, 0.36));
  g.add(box(0.078, 0.135, 0.058, m.obsidian, 0, -0.115, 0.145, 0.36));
  g.add(box(0.078, 0.024, 0.098, m.gunmetal, 0, -0.205, 0.18, 0.36));

  return g;
}

/**
 * 3. IMPULSE SHOTGUN (Orange #ff8c24)
 * Heavy twin-tube scattergun, ventilated heatshield, glowing kinetic pump forend, tactical stock.
 */
function buildShotgun(): THREE.Group {
  const g = new THREE.Group();
  const m = createMaterials(0xff8c24);

  // Chunky chamfered receiver
  g.add(box(0.115, 0.135, 0.42, m.obsidian, 0, 0.015, 0.04));
  g.add(box(0.086, 0.028, 0.44, m.gunmetal, 0, 0.086, 0.02));
  // Side kinetic capacitor bars
  g.add(box(0.122, 0.028, 0.18, m.glow, 0, 0.028, 0.05));
  g.add(box(0.124, 0.01, 0.15, m.core, 0, 0.028, 0.05));

  // Compact tactical stock & pistol grip
  g.add(box(0.076, 0.115, 0.22, m.obsidian, 0, -0.01, 0.33, 0.12));
  g.add(box(0.082, 0.135, 0.036, m.grip, 0, -0.022, 0.44));
  g.add(box(0.074, 0.175, 0.088, m.grip, 0, -0.11, 0.15, 0.32));

  // Heavy twin barrels + ventilated top shroud
  g.add(cyl(0.028, 0.028, 0.54, 8, m.titanium, -0.03, 0.052, -0.34));
  g.add(cyl(0.028, 0.028, 0.54, 8, m.titanium, 0.03, 0.052, -0.34));
  g.add(box(0.092, 0.024, 0.42, m.gunmetal, 0, 0.078, -0.28));

  // Flared muzzle choke
  g.add(box(0.112, 0.086, 0.068, m.obsidian, 0, 0.042, -0.6));
  g.add(box(0.116, 0.018, 0.045, m.glow, 0, 0.042, -0.6));

  // Lower magazine tube + iconic glowing ribbed pump forend
  g.add(cyl(0.026, 0.026, 0.46, 8, m.gunmetal, 0, -0.004, -0.31));
  g.add(box(0.108, 0.076, 0.26, m.obsidian, 0, -0.015, -0.28));
  for (const zRib of [-0.19, -0.25, -0.31, -0.37]) {
    g.add(box(0.116, 0.066, 0.026, m.glow, 0, -0.015, zRib));
  }
  g.add(box(0.118, 0.016, 0.22, m.core, 0, -0.015, -0.28));

  return g;
}

/**
 * 4. TACTICAL CYBER PISTOL (Emerald #39e58c)
 * Chamfered two-tone slide, glowing tritium iron sights, under-barrel laser module, crisp grip.
 */
function buildPistol(): THREE.Group {
  const g = new THREE.Group();
  const m = createMaterials(0x39e58c);

  // Two-tone chamfered slide
  g.add(box(0.074, 0.078, 0.32, m.titanium, 0, 0.044, -0.05));
  g.add(box(0.06, 0.022, 0.31, m.gunmetal, 0, 0.084, -0.05));
  // Glowing emerald side rail + white core
  g.add(box(0.079, 0.02, 0.23, m.glow, 0, 0.044, -0.06));
  g.add(box(0.081, 0.008, 0.2, m.core, 0, 0.044, -0.06));

  // Tritium iron sights (front + twin rear dots)
  g.add(box(0.016, 0.022, 0.024, m.glow, 0, 0.102, -0.19));
  g.add(box(0.014, 0.018, 0.018, m.glow, -0.022, 0.1, 0.09));
  g.add(box(0.014, 0.018, 0.018, m.glow, 0.022, 0.1, 0.09));

  // Lower polymer/obsidian frame + under-barrel micro-laser
  // Traseira recuada 0,0002: coplanar a outra peça, a face visível mudava ao juntar as malhas.
  g.add(box(0.066, 0.046, 0.2798, m.obsidian, 0, -0.012, -0.0301));
  g.add(box(0.048, 0.036, 0.1, m.gunmetal, 0, -0.046, -0.12));
  g.add(cyl(0.012, 0.012, 0.02, 8, m.glow, 0, -0.046, -0.172));

  // Trigger guard + ergonomic grip + extended mag baseplate
  g.add(box(0.024, 0.012, 0.085, m.obsidian, 0, -0.066, -0.01));
  g.add(box(0.064, 0.175, 0.086, m.grip, 0, -0.108, 0.082, 0.26));
  g.add(box(0.068, 0.024, 0.094, m.gunmetal, 0, -0.192, 0.105, 0.26));
  g.add(box(0.07, 0.01, 0.06, m.glow, 0, -0.192, 0.105, 0.26));

  return g;
}

/**
 * 5. PULSE SMG (Cyan #26d9ff)
 * Compact futuristic Vector/PDW, micro reflex holo-sight, ported compensator, forward angled energy mag.
 */
function buildSmg(): THREE.Group {
  const g = new THREE.Group();
  const m = createMaterials(0x26d9ff);

  // Angular PDW main chassis
  g.add(box(0.096, 0.125, 0.4, m.obsidian, 0, 0.012, 0.0));
  // Traseira recuada 0,0002: coplanar a outra peça, a face visível mudava ao juntar as malhas.
  g.add(box(0.074, 0.032, 0.4398, m.titanium, 0, 0.082, -0.0201));

  // Integrated micro reflex holo-sight
  g.add(box(0.064, 0.052, 0.11, m.gunmetal, 0, 0.118, 0.02));
  g.add(box(0.046, 0.036, 0.012, m.glow, 0, 0.12, -0.025));

  // Extended ported compensator barrel
  g.add(cyl(0.026, 0.03, 0.26, 8, m.gunmetal, 0, 0.034, -0.31));
  g.add(box(0.066, 0.064, 0.12, m.obsidian, 0, 0.034, -0.38));
  g.add(box(0.07, 0.014, 0.08, m.glow, 0, 0.034, -0.38));

  // Dual glowing cyan pulse strips along receiver
  g.add(box(0.104, 0.024, 0.3, m.glow, 0, 0.026, -0.02));
  g.add(box(0.106, 0.009, 0.27, m.core, 0, 0.026, -0.02));

  // Compact folding skeletal stock
  g.add(box(0.048, 0.026, 0.18, m.gunmetal, 0, 0.046, 0.28));
  g.add(box(0.042, 0.022, 0.17, m.gunmetal, 0, -0.016, 0.27, 0.2));
  g.add(box(0.056, 0.105, 0.032, m.grip, 0, 0.01, 0.37));

  // Rear grip + iconic forward-angled glowing cyan energy magazine
  g.add(box(0.068, 0.17, 0.084, m.grip, 0, -0.105, 0.14, 0.28));
  g.add(box(0.062, 0.22, 0.076, m.gunmetal, 0, -0.135, -0.09, -0.24));
  g.add(box(0.068, 0.165, 0.042, m.glow, 0, -0.14, -0.09, -0.24));
  g.add(box(0.07, 0.14, 0.016, m.core, 0, -0.14, -0.09, -0.24));

  return g;
}

const WEAPON_BUILDERS: Record<WeaponId, () => THREE.Group> = {
  sniper: buildSniper,
  revolver: buildRevolver,
  shotgun: buildShotgun,
  pistol: buildPistol,
  smg: buildSmg,
};

export type WeaponUsage = 'viewmodel' | 'avatar';

const weaponPrototypes = new Map<string, THREE.Group>();

function buildMergedWeapon(id: WeaponId): THREE.Group {
  const weapon = WEAPON_BUILDERS[id]();
  mergeChildMeshesByMaterial(weapon);
  return weapon;
}

function cloneWithOwnMaterials(weapon: THREE.Group): THREE.Group {
  const copy = weapon.clone();
  const meshes = copy.children as THREE.Mesh<THREE.BufferGeometry, THREE.Material>[];
  // A ordem dos ids dos materiais define a ordem de desenho: os clones a mantêm.
  [...meshes]
    .sort((a, b) => a.material.id - b.material.id)
    .forEach((mesh) => {
      mesh.material = mesh.material.clone();
    });
  return copy;
}

function getWeaponPrototype(id: WeaponId, usage: WeaponUsage): THREE.Group {
  const key = `${usage}:${id}`;
  let prototype = weaponPrototypes.get(key);
  if (!prototype) {
    prototype =
      usage === 'avatar'
        ? cloneWithOwnMaterials(getWeaponPrototype(id, 'viewmodel'))
        : buildMergedWeapon(id);
    weaponPrototypes.set(key, prototype);
  }
  return prototype;
}

/**
 * Builds a complete, editable Three.js futuristic 3D weapon model.
 * Used both for the first-person viewmodel AND the live 3D rotating menu cards!
 * As cópias do mesmo uso compartilham geometrias e materiais: quem usa não deve liberá-los.
 * Os usos têm materiais separados porque as cenas têm luzes diferentes.
 */
export function buildWeaponMesh(id: WeaponId, usage: WeaponUsage = 'viewmodel'): THREE.Group {
  return getWeaponPrototype(id, usage).clone();
}
