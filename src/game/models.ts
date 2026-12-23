import * as THREE from 'three';
import {
  BoulderPlacement,
  BuildingPlacement,
  FROZEN_POND,
  LampPlacement,
  SnowmanPlacement,
  TreePlacement,
} from './townLayout';
import { ProceduralTextures } from './textures';
import { SkinDef } from './types';

export interface TruckRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  cabPaintMat: THREE.MeshPhysicalMaterial;
  accentPaintMat: THREE.MeshStandardMaterial;
  bladeGroup: THREE.Group;
  bladeMeshMat: THREE.MeshStandardMaterial;
  bladeWings: THREE.Mesh[];
  frontWheelPivots: THREE.Group[];
  wheelMeshes: THREE.Object3D[];
  beaconGroup: THREE.Group;
  headlightGlow: THREE.MeshStandardMaterial;
  exhaustTip: THREE.Object3D;
  saltPile: THREE.Mesh;
  boostFlames: THREE.Mesh[];
  shadowPlane: THREE.Mesh;
}

export interface BuildingRig {
  group: THREE.Group;
  chimneyWorldPos: THREE.Vector3 | null;
}

export interface LampRig {
  group: THREE.Group;
  bulbMat: THREE.MeshStandardMaterial;
  glowDisc: THREE.Mesh;
  x: number;
  z: number;
  litBoost: number;
}

export interface SnowmanRig {
  group: THREE.Group;
  x: number;
  z: number;
  jumpVel: number;
  jumpY: number;
  squash: number;
}

function addContactShadow(parent: THREE.Group, tex: THREE.CanvasTexture, width: number, depth: number, opacity = 0.45): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(width, depth);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.025;
  parent.add(mesh);
  return mesh;
}

export function buildTruckModel(tex: ProceduralTextures, skin: SkinDef): TruckRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const shadowPlane = addContactShadow(root, tex.contactShadow, 3.6, 5.2, 0.48);

  const chassisMat = new THREE.MeshStandardMaterial({ color: 0x262d36, roughness: 0.68, metalness: 0.55 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdce4ee, roughness: 0.2, metalness: 0.92 });
  const rubberMat = new THREE.MeshStandardMaterial({ color: 0x1d2025, roughness: 0.92, metalness: 0.05 });
  const cabPaintMat = new THREE.MeshPhysicalMaterial({
    color: skin.hex,
    roughness: 0.22,
    metalness: 0.14,
    clearcoat: 0.85,
    clearcoatRoughness: 0.16,
  });
  const accentPaintMat = new THREE.MeshStandardMaterial({
    color: skin.accentHex,
    roughness: 0.34,
    metalness: 0.35,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x8cc2dc,
    roughness: 0.08,
    metalness: 0.1,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.84,
  });
  const bedWoodMat = new THREE.MeshStandardMaterial({
    map: tex.woodAlbedo,
    color: 0xa6744f,
    roughness: 0.84,
    metalness: 0.04,
  });
  const headlightGlow = new THREE.MeshStandardMaterial({
    color: 0xfff7dc,
    emissive: 0xffd578,
    emissiveIntensity: 2.0,
    roughness: 0.2,
  });

  // 1. Heavy steel chassis frame
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.3, 3.55), chassisMat);
  chassis.position.set(0, 0.54, 0);
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  bodyGroup.add(chassis);

  // Rear bumper
  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.24, 0.28), chromeMat);
  rearBumper.position.set(0, 0.52, -1.85);
  rearBumper.castShadow = true;
  bodyGroup.add(rearBumper);

  // Tail lights
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xff3b30, emissive: 0xd9251c, emissiveIntensity: 1.2, roughness: 0.2 });
  for (const sx of [-0.66, 0.66]) {
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.08), tailMat);
    tl.position.set(sx, 0.78, -1.82);
    bodyGroup.add(tl);
  }

  // 2. Vintage Rounded Cab (ExtrudeGeometry side profile with bevels!)
  const cabShape = new THREE.Shape();
  cabShape.moveTo(-0.4, 0);
  cabShape.lineTo(1.55, 0);
  cabShape.lineTo(1.55, 0.72);
  cabShape.quadraticCurveTo(1.52, 0.86, 1.32, 0.88);
  cabShape.lineTo(0.66, 0.92);
  cabShape.lineTo(0.42, 1.56);
  cabShape.quadraticCurveTo(0.35, 1.66, 0.18, 1.66);
  cabShape.lineTo(-0.34, 1.66);
  cabShape.quadraticCurveTo(-0.46, 1.64, -0.46, 1.5);
  cabShape.closePath();

  const cabGeo = new THREE.ExtrudeGeometry(cabShape, {
    depth: 1.56,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.07,
    bevelSegments: 3,
  });
  cabGeo.translate(0, 0, -0.78);
  cabGeo.rotateY(-Math.PI / 2); // so +Z is forward!
  const cab = new THREE.Mesh(cabGeo, cabPaintMat);
  cab.position.set(0, 0.66, 0.08);
  cab.castShadow = true;
  cab.receiveShadow = true;
  bodyGroup.add(cab);

  // Accent stripe along cab hood
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.12, 1.72), accentPaintMat);
  stripe.position.set(0, 1.18, 0.72);
  bodyGroup.add(stripe);

  // Chrome radiator grille bars on front (+Z)
  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.48, 0.1), chromeMat);
  grille.position.set(0, 1.04, 1.72);
  bodyGroup.add(grille);

  for (let i = -2; i <= 2; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.04, 0.12), chassisMat);
    slat.position.set(0, 1.04 + i * 0.09, 1.73);
    bodyGroup.add(slat);
  }

  // Round headlights
  for (const sx of [-0.6, 0.6]) {
    const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.19, 0.14, 16), chromeMat);
    bezel.rotation.x = Math.PI / 2;
    bezel.position.set(sx, 1.08, 1.7);
    bodyGroup.add(bezel);

    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.06, 16), headlightGlow);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(sx, 1.08, 1.76);
    bodyGroup.add(lens);
  }

  // Windshield + side windows
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.56, 0.1), glassMat);
  windshield.position.set(0, 1.9, 0.66);
  windshield.rotation.x = -0.34;
  bodyGroup.add(windshield);

  const rearWindow = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.44, 0.08), glassMat);
  rearWindow.position.set(0, 1.92, -0.44);
  bodyGroup.add(rearWindow);

  for (const sx of [-0.84, 0.84]) {
    const sideWin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.46, 0.72), glassMat);
    sideWin.position.set(sx, 1.9, 0.12);
    bodyGroup.add(sideWin);
  }

  // Wheel fender arches
  for (const sx of [-0.86, 0.86]) {
    for (const sz of [1.05, -1.02]) {
      const fender = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 1.02), cabPaintMat);
      fender.position.set(sx, 0.92, sz);
      fender.castShadow = true;
      bodyGroup.add(fender);
    }
  }

  // 3. Wooden Cargo Bed + Golden Salt Mound
  const bedBase = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.22, 1.62), chassisMat);
  bedBase.position.set(0, 0.74, -1.16);
  bedBase.castShadow = true;
  bodyGroup.add(bedBase);

  for (const sx of [-0.84, 0.84]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.62, 1.6), bedWoodMat);
    wall.position.set(sx, 1.12, -1.16);
    wall.castShadow = true;
    bodyGroup.add(wall);
  }
  const tailgate = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.56, 0.12), bedWoodMat);
  tailgate.position.set(0, 1.1, -1.9);
  tailgate.castShadow = true;
  bodyGroup.add(tailgate);

  const saltMat = new THREE.MeshStandardMaterial({ color: 0xf4dca4, roughness: 0.92, metalness: 0.0 });
  const saltPile = new THREE.Mesh(new THREE.ConeGeometry(0.86, 0.66, 9), saltMat);
  saltPile.scale.set(0.92, 0.85, 1.05);
  saltPile.position.set(0, 1.24, -1.12);
  saltPile.castShadow = true;
  bodyGroup.add(saltPile);

  // 4. Roof Rack & Rotating Amber Beacon Lights
  const rack = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.1, 0.42), chassisMat);
  rack.position.set(0, 2.43, 0.12);
  bodyGroup.add(rack);

  const beaconGroup = new THREE.Group();
  beaconGroup.position.set(0, 2.55, 0.12);
  bodyGroup.add(beaconGroup);

  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xffaa22,
    emissive: 0xff9500,
    emissiveIntensity: 2.2,
    roughness: 0.15,
  });
  for (const sx of [-0.42, 0.42]) {
    const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.2, 12), beaconMat);
    dome.position.set(sx, 0, 0);
    beaconGroup.add(dome);

    const reflector = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.26), chromeMat);
    reflector.position.set(sx, 0.01, 0);
    beaconGroup.add(reflector);
  }

  // 5. Chrome Exhaust Pipe (TubeGeometry!)
  const pipeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.76, 0.72, -0.35),
    new THREE.Vector3(0.96, 1.05, -0.45),
    new THREE.Vector3(0.96, 2.38, -0.45),
    new THREE.Vector3(0.96, 2.55, -0.58),
  ]);
  const pipeGeo = new THREE.TubeGeometry(pipeCurve, 12, 0.075, 8, false);
  const pipeMesh = new THREE.Mesh(pipeGeo, chromeMat);
  pipeMesh.castShadow = true;
  bodyGroup.add(pipeMesh);

  const exhaustTip = new THREE.Object3D();
  exhaustTip.position.set(0.96, 2.6, -0.62);
  bodyGroup.add(exhaustTip);

  // Boost exhaust flames (hidden until turbo boost active)
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.9 });
  const boostFlames: THREE.Mesh[] = [];
  for (const sx of [-0.46, 0.46]) {
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.95, 8), flameMat);
    flame.rotation.x = -Math.PI / 2;
    flame.position.set(sx, 0.48, -2.35);
    flame.visible = false;
    bodyGroup.add(flame);
    boostFlames.push(flame);
  }

  // 6. Chunky Rugged Wheels (front pair steer!)
  const tireGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.34, 16);
  tireGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.38, 12);
  hubGeo.rotateZ(Math.PI / 2);
  const frontWheelPivots: THREE.Group[] = [];
  const wheelMeshes: THREE.Object3D[] = [];

  const wheelCoords: Array<[number, number, boolean]> = [
    [-0.95, 1.05, true],
    [0.95, 1.05, true],
    [-0.95, -1.02, false],
    [0.95, -1.02, false],
  ];
  for (const [wx, wz, isFront] of wheelCoords) {
    const wheelGroup = new THREE.Group();
    const tire = new THREE.Mesh(tireGeo, rubberMat);
    tire.castShadow = true;
    const hub = new THREE.Mesh(hubGeo, chromeMat);
    wheelGroup.add(tire, hub);
    // Tiny cross lug so spinning reads clearly
    const lug = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.08, 0.34), chassisMat);
    wheelGroup.add(lug);

    if (isFront) {
      const pivot = new THREE.Group();
      pivot.position.set(wx, 0.46, wz);
      pivot.add(wheelGroup);
      root.add(pivot);
      frontWheelPivots.push(pivot);
    } else {
      wheelGroup.position.set(wx, 0.46, wz);
      root.add(wheelGroup);
    }
    wheelMeshes.push(wheelGroup);
  }

  // 7. Upgradeable Curved Front Plow Blade
  const bladeGroup = new THREE.Group();
  bladeGroup.position.set(0, 0.56, 2.24);
  bodyGroup.add(bladeGroup);

  // Hydraulic push arms
  for (const sx of [-0.52, 0.52]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.72), chassisMat);
    arm.position.set(sx, 0.02, -0.34);
    bladeGroup.add(arm);

    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.56, 8), chromeMat);
    cyl.rotation.x = Math.PI / 4;
    cyl.position.set(sx * 0.8, 0.24, -0.25);
    bladeGroup.add(cyl);
  }

  // Curved plow scoop profile
  const scoopShape = new THREE.Shape();
  scoopShape.moveTo(0, -0.44);
  scoopShape.quadraticCurveTo(0.28, -0.1, 0.16, 0.42);
  scoopShape.quadraticCurveTo(0.08, 0.52, -0.02, 0.48);
  scoopShape.quadraticCurveTo(0.12, 0.02, -0.1, -0.38);
  scoopShape.closePath();

  const scoopGeo = new THREE.ExtrudeGeometry(scoopShape, {
    depth: 2.7,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
  scoopGeo.translate(0, 0, -1.35);
  scoopGeo.rotateY(Math.PI / 2);

  const bladeMeshMat = new THREE.MeshStandardMaterial({
    map: tex.plowChevron,
    color: 0xf4b63f,
    roughness: 0.34,
    metalness: 0.48,
  });
  const bladeCore = new THREE.Mesh(scoopGeo, bladeMeshMat);
  bladeCore.castShadow = true;
  bladeCore.receiveShadow = true;
  bladeGroup.add(bladeCore);

  // Side extension wings (visually widen as you upgrade blade level!)
  const bladeWings: THREE.Mesh[] = [];
  for (const sx of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.9, 0.14), bladeMeshMat);
    wing.position.set(sx * 1.56, 0.02, 0.12);
    wing.rotation.y = -sx * 0.28;
    wing.castShadow = true;
    bladeGroup.add(wing);
    bladeWings.push(wing);
  }

  // Top rubber snow deflector lip
  const topLip = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.12, 0.2), rubberMat);
  topLip.position.set(0, 0.52, 0.02);
  bladeGroup.add(topLip);

  return {
    root,
    bodyGroup,
    cabPaintMat,
    accentPaintMat,
    bladeGroup,
    bladeMeshMat,
    bladeWings,
    frontWheelPivots,
    wheelMeshes,
    beaconGroup,
    headlightGlow,
    exhaustTip,
    saltPile,
    boostFlames,
    shadowPlane,
  };
}

export function applyTruckUpgradesAndSkin(rig: TruckRig, bladeLevel: number, skin: SkinDef): void {
  rig.cabPaintMat.color.setHex(skin.hex);
  rig.accentPaintMat.color.setHex(skin.accentHex);

  const scaleX = 0.95 + (bladeLevel - 1) * 0.2;
  rig.bladeGroup.scale.set(scaleX, 1 + (bladeLevel - 1) * 0.04, 1 + (bladeLevel - 1) * 0.05);

  const tierColors = [0xf4b63f, 0xf27d29, 0x2692b8, 0xd8d3c8, 0xf5c84c];
  rig.bladeMeshMat.color.setHex(tierColors[Math.min(tierColors.length - 1, bladeLevel - 1)]);
  rig.bladeMeshMat.metalness = bladeLevel >= 4 ? 0.78 : 0.45;
  rig.bladeMeshMat.roughness = bladeLevel >= 4 ? 0.22 : 0.36;

  rig.bladeWings.forEach((wing) => {
    wing.visible = bladeLevel >= 2;
    wing.scale.x = bladeLevel >= 4 ? 1.45 : 1.0;
  });
}

export function buildBuildingModel(b: BuildingPlacement, tex: ProceduralTextures): BuildingRig {
  const group = new THREE.Group();
  group.position.set(b.x, 0, b.z);
  group.rotation.y = b.rotY;

  addContactShadow(group, tex.contactShadow, b.width + 1.8, b.depth + 1.8, 0.42);

  const stoneMat = new THREE.MeshStandardMaterial({ map: tex.stoneWall, roughness: 0.9, metalness: 0.02 });
  const wallMat = new THREE.MeshStandardMaterial({
    map: b.style === 'bakery' ? undefined : tex.woodAlbedo,
    color: b.wallColor,
    roughness: 0.85,
    metalness: 0.02,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x452c1c, roughness: 0.78, metalness: 0.05 });
  const roofMat = new THREE.MeshStandardMaterial({ map: tex.roofShingle, color: b.roofColor, roughness: 0.74, metalness: 0.08 });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f8fc, roughness: 0.86, metalness: 0.0 });
  const windowGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffe49e,
    emissive: 0xffa638,
    emissiveIntensity: 1.35,
    roughness: 0.2,
  });

  // 1. Stone foundation plinth
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(b.width + 0.24, 0.56, b.depth + 0.24), stoneMat);
  plinth.position.y = 0.28;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  // 2. Main chalet body
  const body = new THREE.Mesh(new THREE.BoxGeometry(b.width, b.height, b.depth), wallMat);
  body.position.y = 0.56 + b.height * 0.5;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Corner timber posts
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, b.height + 0.08, 0.24), trimMat);
      post.position.set(sx * (b.width * 0.5 - 0.04), 0.56 + b.height * 0.5, sz * (b.depth * 0.5 - 0.04));
      group.add(post);
    }
  }

  // 3. Pitched gable roof with thick overhanging snow blanket
  const roofPeak = b.height * 0.62;
  const rShape = new THREE.Shape();
  const rw = b.width * 0.5 + 0.52;
  rShape.moveTo(-rw, 0);
  rShape.lineTo(0, roofPeak);
  rShape.lineTo(rw, 0);
  rShape.lineTo(rw - 0.16, -0.18);
  rShape.lineTo(0, roofPeak - 0.34);
  rShape.lineTo(-rw + 0.16, -0.18);
  rShape.closePath();

  const roofGeo = new THREE.ExtrudeGeometry(rShape, {
    depth: b.depth + 0.9,
    bevelEnabled: false,
  });
  roofGeo.translate(0, 0, -(b.depth + 0.9) * 0.5);
  const roofMesh = new THREE.Mesh(roofGeo, roofMat);
  roofMesh.position.y = 0.56 + b.height - 0.06;
  roofMesh.castShadow = true;
  roofMesh.receiveShadow = true;
  group.add(roofMesh);

  // Triangular gable wall infill
  const gShape = new THREE.Shape();
  gShape.moveTo(-b.width * 0.5, 0);
  gShape.lineTo(0, roofPeak - 0.2);
  gShape.lineTo(b.width * 0.5, 0);
  gShape.closePath();
  const gGeo = new THREE.ExtrudeGeometry(gShape, { depth: b.depth - 0.02, bevelEnabled: false });
  gGeo.translate(0, 0, -(b.depth - 0.02) * 0.5);
  const gMesh = new THREE.Mesh(gGeo, wallMat);
  gMesh.position.y = 0.56 + b.height - 0.02;
  group.add(gMesh);

  // Cozy thick snow cap draped over the gable
  const sShape = new THREE.Shape();
  sShape.moveTo(-rw - 0.08, -0.02);
  sShape.lineTo(0, roofPeak + 0.28);
  sShape.lineTo(rw + 0.08, -0.02);
  sShape.lineTo(rw - 0.1, -0.22);
  sShape.lineTo(0, roofPeak - 0.02);
  sShape.lineTo(-rw + 0.1, -0.22);
  sShape.closePath();

  const sGeo = new THREE.ExtrudeGeometry(sShape, {
    depth: b.depth + 0.96,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  sGeo.translate(0, 0, -(b.depth + 0.96) * 0.5);
  const snowRoof = new THREE.Mesh(sGeo, snowMat);
  snowRoof.position.y = 0.56 + b.height + 0.08;
  snowRoof.receiveShadow = true;
  group.add(snowRoof);

  // 4. Warm glowing front & side windows
  const addWindow = (wx: number, wy: number, wz: number, ry: number) => {
    const wg = new THREE.Group();
    wg.position.set(wx, wy, wz);
    wg.rotation.y = ry;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.05, 0.12), trimMat);
    const pane = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.86, 0.14), windowGlowMat);
    const muntinV = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.88, 0.16), trimMat);
    const muntinH = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.06, 0.16), trimMat);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.14, 0.22), snowMat);
    sill.position.y = -0.52;
    wg.add(frame, pane, muntinV, muntinH, sill);
    group.add(wg);
  };

  if (b.style === 'garage') {
    // Open cozy Alpine Plow Workshop bay door facing +Z
    const bayFrame = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.2, 0.24), trimMat);
    bayFrame.position.set(0, 1.56, b.depth * 0.5 + 0.04);
    group.add(bayFrame);

    const bayGlow = new THREE.Mesh(
      new THREE.BoxGeometry(2.75, 1.9, 0.2),
      new THREE.MeshStandardMaterial({ color: 0xffd788, emissive: 0xff9a26, emissiveIntensity: 1.15, roughness: 0.5 }),
    );
    bayGlow.position.set(0, 1.48, b.depth * 0.5 + 0.05);
    group.add(bayGlow);

    // Overhead shop sign beam
    const signBoard = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.56, 0.18), new THREE.MeshStandardMaterial({ color: 0xf4b63f, roughness: 0.35, metalness: 0.3 }));
    signBoard.position.set(0, 3.1, b.depth * 0.5 + 0.18);
    group.add(signBoard);
  } else {
    // Door + windows
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.65, 0.14), new THREE.MeshStandardMaterial({ color: 0x5c2f24, roughness: 0.72 }));
    door.position.set(0, 1.38, b.depth * 0.5 + 0.02);
    group.add(door);

    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), new THREE.MeshStandardMaterial({ color: 0xf2c14e, metalness: 0.85, roughness: 0.2 }));
    knob.position.set(0.32, 1.35, b.depth * 0.5 + 0.11);
    group.add(knob);

    if (b.hasWreath) {
      const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.075, 8, 16), new THREE.MeshStandardMaterial({ color: 0x2a6f44, roughness: 0.85 }));
      wreath.position.set(0, 1.72, b.depth * 0.5 + 0.11);
      group.add(wreath);
      const bow = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.08), new THREE.MeshStandardMaterial({ color: 0xd1382c, roughness: 0.5 }));
      bow.position.set(0, 1.94, b.depth * 0.5 + 0.14);
      group.add(bow);
    }

    if (b.style === 'bakery') {
      const awning = new THREE.Mesh(new THREE.BoxGeometry(b.width * 0.82, 0.18, 1.05), new THREE.MeshStandardMaterial({ color: 0xc93b32, roughness: 0.65 }));
      awning.position.set(0, 2.38, b.depth * 0.5 + 0.42);
      awning.rotation.x = 0.28;
      awning.castShadow = true;
      group.add(awning);
    }

    if (b.width >= 4.6) {
      addWindow(-b.width * 0.3, 1.9, b.depth * 0.5 + 0.01, 0);
      addWindow(b.width * 0.3, 1.9, b.depth * 0.5 + 0.01, 0);
    }
    // Back windows
    addWindow(-b.width * 0.24, 1.9, -b.depth * 0.5 - 0.01, Math.PI);
    addWindow(b.width * 0.24, 1.9, -b.depth * 0.5 - 0.01, Math.PI);
    // Side windows
    addWindow(b.width * 0.5 + 0.01, 1.9, 0, Math.PI / 2);
    addWindow(-b.width * 0.5 - 0.01, 1.9, 0, -Math.PI / 2);
  }

  // 5. Chimney + smoke anchor
  let chimneyWorldPos: THREE.Vector3 | null = null;
  if (b.hasChimney) {
    const chMat = new THREE.MeshStandardMaterial({ color: 0x8b4d3e, roughness: 0.9 });
    const chim = new THREE.Mesh(new THREE.BoxGeometry(0.72, 1.95, 0.72), chMat);
    const localX = b.width * 0.26;
    const localZ = -b.depth * 0.16;
    const localY = 0.56 + b.height + roofPeak * 0.55;
    chim.position.set(localX, localY, localZ);
    chim.castShadow = true;
    group.add(chim);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.18, 0.92), stoneMat);
    cap.position.set(localX, localY + 0.98, localZ);
    group.add(cap);

    chimneyWorldPos = new THREE.Vector3(localX, localY + 1.15, localZ);
    chimneyWorldPos.applyAxisAngle(new THREE.Vector3(0, 1, 0), b.rotY);
    chimneyWorldPos.add(new THREE.Vector3(b.x, 0, b.z));
  }

  return { group, chimneyWorldPos };
}

export function buildClockTower(tex: ProceduralTextures): THREE.Group {
  const g = new THREE.Group();
  addContactShadow(g, tex.contactShadow, 6.4, 6.4, 0.5);

  const stoneMat = new THREE.MeshStandardMaterial({ map: tex.stoneWall, roughness: 0.88 });
  const timberMat = new THREE.MeshStandardMaterial({ color: 0x5c3824, roughness: 0.78 });
  const plasterMat = new THREE.MeshStandardMaterial({ color: 0xefe3ce, roughness: 0.85 });
  const roofMat = new THREE.MeshStandardMaterial({ map: tex.roofShingle, color: 0x304754, roughness: 0.65, metalness: 0.15 });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f8fc, roughness: 0.85 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xe6b64c, roughness: 0.24, metalness: 0.88 });
  const faceMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e6,
    emissive: 0xffcf78,
    emissiveIntensity: 0.95,
    roughness: 0.3,
  });

  // Stepped circular stone plaza pedestal
  const step1 = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.4, 0.42, 12), stoneMat);
  step1.position.y = 0.21;
  step1.receiveShadow = true;
  step1.castShadow = true;
  g.add(step1);

  const base = new THREE.Mesh(new THREE.BoxGeometry(3.1, 2.4, 3.1), stoneMat);
  base.position.y = 1.6;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  const mid = new THREE.Mesh(new THREE.BoxGeometry(2.55, 3.2, 2.55), plasterMat);
  mid.position.y = 4.3;
  mid.castShadow = true;
  mid.receiveShadow = true;
  g.add(mid);

  // Timber frame corners
  for (const sx of [-1.22, 1.22]) {
    for (const sz of [-1.22, 1.22]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.3, 0.24), timberMat);
      post.position.set(sx, 4.3, sz);
      g.add(post);
    }
  }

  // Glowing clock faces on all 4 sides
  for (let i = 0; i < 4; i++) {
    const faceGrp = new THREE.Group();
    faceGrp.rotation.y = (i * Math.PI) / 2;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.08, 10, 24), brassMat);
    rim.position.set(0, 4.85, 1.32);
    const dial = new THREE.Mesh(new THREE.CircleGeometry(0.74, 24), faceMat);
    dial.position.set(0, 4.85, 1.31);
    const hand1 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.46, 0.05), timberMat);
    hand1.position.set(0, 5.02, 1.35);
    const hand2 = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.08, 0.05), timberMat);
    hand2.position.set(0.14, 4.85, 1.35);
    faceGrp.add(rim, dial, hand1, hand2);
    g.add(faceGrp);
  }

  // Steep alpine clock spire with snow cap
  const spire = new THREE.Mesh(new THREE.ConeGeometry(2.35, 3.6, 4), roofMat);
  spire.rotation.y = Math.PI / 4;
  spire.position.y = 7.65;
  spire.castShadow = true;
  g.add(spire);

  const spireSnow = new THREE.Mesh(new THREE.ConeGeometry(1.55, 2.2, 4), snowMat);
  spireSnow.rotation.y = Math.PI / 4;
  spireSnow.position.y = 8.45;
  g.add(spireSnow);

  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 12), brassMat);
  finial.position.y = 9.7;
  g.add(finial);

  return g;
}

export function buildLampPost(p: LampPlacement): LampRig {
  const g = new THREE.Group();
  g.position.set(p.x, 0, p.z);

  const ironMat = new THREE.MeshStandardMaterial({ color: 0x262e38, roughness: 0.55, metalness: 0.72 });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xffebba,
    emissive: 0xffae3d,
    emissiveIntensity: 1.5,
    roughness: 0.15,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 0.45, 8), ironMat);
  base.position.y = 0.22;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.1, 3.1, 8), ironMat);
  pole.position.y = 1.9;
  pole.castShadow = true;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.16, 0.16, 8), ironMat);
  neck.position.y = 3.45;
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), bulbMat);
  bulb.position.y = 3.68;
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.24, 8), ironMat);
  hat.position.y = 3.96;

  // Soft warm ground halo disc
  const haloMat = new THREE.MeshBasicMaterial({
    color: 0xffcb66,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
  });
  const glowDisc = new THREE.Mesh(new THREE.CircleGeometry(2.4, 20), haloMat);
  glowDisc.rotation.x = -Math.PI / 2;
  glowDisc.position.y = 0.04;

  g.add(base, pole, neck, bulb, hat, glowDisc);
  return { group: g, bulbMat, glowDisc, x: p.x, z: p.z, litBoost: 0 };
}

export function buildSnowman(s: SnowmanPlacement, tex: ProceduralTextures): SnowmanRig {
  const g = new THREE.Group();
  g.position.set(s.x, 0, s.z);
  g.rotation.y = s.rotY;
  addContactShadow(g, tex.contactShadow, 1.8, 1.8, 0.36);

  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f8fc, roughness: 0.85 });
  const coalMat = new THREE.MeshStandardMaterial({ color: 0x1e2226, roughness: 0.9 });
  const carrotMat = new THREE.MeshStandardMaterial({ color: 0xe66a22, roughness: 0.65 });
  const scarfMat = new THREE.MeshStandardMaterial({ color: 0xc83e32, roughness: 0.82 });

  const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 10), snowMat);
  b1.position.y = 0.52;
  b1.castShadow = true;
  const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 10), snowMat);
  b2.position.y = 1.24;
  b2.castShadow = true;
  const b3 = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), snowMat);
  b3.position.y = 1.82;
  b3.castShadow = true;

  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.08, 8, 16), scarfMat);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 1.56;

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.34, 8), carrotMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 1.82, 0.38);

  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 6), coalMat);
  eyeL.position.set(-0.11, 1.9, 0.27);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.11;

  const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.06, 12), coalMat);
  hatBrim.position.y = 2.08;
  const hatTop = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.36, 12), coalMat);
  hatTop.position.y = 2.28;

  g.add(b1, b2, b3, scarf, nose, eyeL, eyeR, hatBrim, hatTop);
  return { group: g, x: s.x, z: s.z, jumpVel: 0, jumpY: 0, squash: 0 };
}

export function buildGoldenDrift(): THREE.Group {
  const g = new THREE.Group();
  const goldSnowMat = new THREE.MeshStandardMaterial({
    color: 0xffdf7e,
    emissive: 0xd99018,
    emissiveIntensity: 0.45,
    roughness: 0.38,
    metalness: 0.35,
  });
  const gemMat = new THREE.MeshStandardMaterial({
    color: 0xffe885,
    emissive: 0xffb703,
    emissiveIntensity: 0.9,
    roughness: 0.15,
    metalness: 0.8,
  });

  const mound1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.86, 1), goldSnowMat);
  mound1.scale.set(1.3, 0.65, 1.15);
  mound1.position.y = 0.22;
  mound1.castShadow = true;

  const mound2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.58, 1), goldSnowMat);
  mound2.scale.set(1.1, 0.72, 1.0);
  mound2.position.set(0.55, 0.18, 0.35);

  const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), gemMat);
  star.position.y = 1.25;
  star.name = 'crystal';

  g.add(mound1, mound2, star);
  return g;
}

export function buildCocoaPickup(): THREE.Group {
  const g = new THREE.Group();
  const mugMat = new THREE.MeshStandardMaterial({ color: 0xc83e32, roughness: 0.32, metalness: 0.15 });
  const cocoaMat = new THREE.MeshStandardMaterial({ color: 0x5c341d, roughness: 0.28 });
  const creamMat = new THREE.MeshStandardMaterial({ color: 0xfff8eb, roughness: 0.85 });
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffb703, transparent: true, opacity: 0.48, depthWrite: false });

  const inner = new THREE.Group();
  inner.name = 'bob';
  const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.36, 0.76, 14), mugMat);
  mug.position.y = 0.78;
  mug.castShadow = true;
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.06, 8, 12, Math.PI), mugMat);
  handle.rotation.z = -Math.PI / 2;
  handle.position.set(0.4, 0.8, 0);
  const liquid = new THREE.Mesh(new THREE.CylinderGeometry(0.37, 0.37, 0.08, 12), cocoaMat);
  liquid.position.y = 1.13;
  const puff = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), creamMat);
  puff.scale.set(1.2, 0.7, 1.2);
  puff.position.y = 1.22;
  inner.add(mug, handle, liquid, puff);

  const ring = new THREE.Mesh(new THREE.RingGeometry(0.72, 0.96, 20), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.12;

  g.add(inner, ring);
  return g;
}

export function buildPineInstanced(trees: TreePlacement[]): THREE.Group {
  const grp = new THREE.Group();
  const count = trees.length;

  const trunkGeo = new THREE.CylinderGeometry(0.2, 0.34, 1.4, 7);
  trunkGeo.translate(0, 0.7, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3a24, roughness: 0.92 });

  const tier1Geo = new THREE.ConeGeometry(1.55, 2.2, 8);
  tier1Geo.translate(0, 2.0, 0);
  const tier2Geo = new THREE.ConeGeometry(1.2, 2.0, 8);
  tier2Geo.translate(0, 3.2, 0);
  const capGeo = new THREE.ConeGeometry(0.84, 1.4, 8);
  capGeo.translate(0, 4.18, 0);

  const foliageMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86, metalness: 0.0 });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f8fc, roughness: 0.82, metalness: 0.0 });

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
  const tier1 = new THREE.InstancedMesh(tier1Geo, foliageMat, count);
  const tier2 = new THREE.InstancedMesh(tier2Geo, foliageMat, count);
  const caps = new THREE.InstancedMesh(capGeo, snowMat, count);

  trunks.castShadow = true;
  tier1.castShadow = true;
  tier1.receiveShadow = true;
  tier2.castShadow = true;
  caps.castShadow = true;

  const dummy = new THREE.Object3D();
  const col = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const t = trees[i];
    dummy.position.set(t.x, 0, t.z);
    dummy.rotation.set(0, t.rotY, 0);
    dummy.scale.setScalar(t.scale);
    dummy.updateMatrix();

    trunks.setMatrixAt(i, dummy.matrix);
    tier1.setMatrixAt(i, dummy.matrix);
    tier2.setMatrixAt(i, dummy.matrix);
    caps.setMatrixAt(i, dummy.matrix);

    col.setHSL(0.39 + t.hueShift * 0.4, 0.36, 0.25 + (t.hueShift + 0.08) * 0.45);
    tier1.setColorAt(i, col);
    col.offsetHSL(0, 0.02, 0.04);
    tier2.setColorAt(i, col);
  }

  trunks.computeBoundingSphere();
  tier1.computeBoundingSphere();
  tier2.computeBoundingSphere();
  caps.computeBoundingSphere();
  grp.add(trunks, tier1, tier2, caps);
  return grp;
}

export function buildBoulderInstanced(boulders: BoulderPlacement[]): THREE.InstancedMesh {
  const geo = new THREE.DodecahedronGeometry(0.95, 0);
  geo.translate(0, 0.45, 0);
  const mat = new THREE.MeshStandardMaterial({ color: 0x828e9c, roughness: 0.9, metalness: 0.04 });
  const mesh = new THREE.InstancedMesh(geo, mat, boulders.length);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  for (let i = 0; i < boulders.length; i++) {
    const b = boulders[i];
    dummy.position.set(b.x, 0, b.z);
    dummy.rotation.set(0, b.rotY, 0);
    dummy.scale.set(b.scaleX, b.scaleY, b.scaleZ);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    const v = 0.52 + (i % 5) * 0.04;
    col.setRGB(v * 0.94, v * 0.97, v * 1.04);
    mesh.setColorAt(i, col);
  }
  mesh.computeBoundingSphere();
  return mesh;
}

export function buildMountainRing(): THREE.Group {
  const grp = new THREE.Group();
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x7c8ea3, roughness: 0.92, metalness: 0.02, flatShading: true });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xeef5fc, roughness: 0.85, metalness: 0.0, flatShading: true });

  const peaks = 20;
  for (let i = 0; i < peaks; i++) {
    const angle = (i / peaks) * Math.PI * 2 + (i % 2) * 0.08;
    const dist = 62 + (i % 3) * 11;
    const h = 18 + ((i * 19) % 18);
    const r = 14 + ((i * 11) % 9);

    const pGrp = new THREE.Group();
    pGrp.position.set(Math.cos(angle) * dist, -1, Math.sin(angle) * dist);
    pGrp.rotation.y = angle + i;

    const mountain = new THREE.Mesh(new THREE.ConeGeometry(r, h, 6), rockMat);
    mountain.position.y = h * 0.5;
    pGrp.add(mountain);

    const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.48, h * 0.48, 6), snowMat);
    cap.position.y = h * 0.77;
    pGrp.add(cap);

    grp.add(pGrp);
  }
  return grp;
}

export function buildFrozenPond(tex: ProceduralTextures): THREE.Group {
  const grp = new THREE.Group();
  grp.position.set(FROZEN_POND.x, 0, FROZEN_POND.z);

  const iceMat = new THREE.MeshPhysicalMaterial({
    map: tex.iceSurface,
    color: 0xaadcf0,
    roughness: 0.14,
    metalness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const pond = new THREE.Mesh(new THREE.CircleGeometry(1, 24), iceMat);
  pond.scale.set(FROZEN_POND.rx, FROZEN_POND.rz, 1);
  pond.rotation.x = -Math.PI / 2;
  pond.position.y = 0.04;
  pond.receiveShadow = true;
  grp.add(pond);

  const rimMat = new THREE.MeshStandardMaterial({ color: 0xeaf2fa, roughness: 0.9 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const bank = new THREE.Mesh(new THREE.DodecahedronGeometry(1.15, 0), rimMat);
    bank.scale.set(1.2, 0.35, 1.0);
    bank.position.set(Math.cos(a) * FROZEN_POND.rx * 0.98, 0.1, Math.sin(a) * FROZEN_POND.rz * 0.98);
    grp.add(bank);
  }
  return grp;
}
