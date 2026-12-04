import * as THREE from 'three';

// Painted cut-outs standing in the world (trees, the Christmas tree): upright pictures that
// turn to face the camera around their own trunk, with a soft round shadow on the ground.
// The pictures are in /public/scenery (painted with FLUX.2 [klein] 4B and cut out by hand).

const plane = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0); // anchored at the bottom
const shadowGeo = new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2);
const shadowMat = new THREE.MeshBasicMaterial({ color: 0x2a4a2a, transparent: true, opacity: 0.18, depthWrite: false });
const loader = new THREE.TextureLoader();
const mats = new Map<string, THREE.MeshBasicMaterial>();
const items: { m: THREE.Mesh; height: number; pic: string }[] = [];
const aspect = new Map<string, number>();

function material(pic: string) {
  let m = mats.get(pic);
  if (m) return m;
  m = new THREE.MeshBasicMaterial({ alphaTest: 0.5, side: THREE.DoubleSide, visible: false });
  mats.set(pic, m);
  const mm = m;
  loader.load(`/scenery/${pic}.webp`, (t) => {
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const img = t.image as { width: number; height: number };
    aspect.set(pic, img.width / img.height);
    mm.map = t; mm.visible = true; mm.needsUpdate = true;
    for (const it of items) if (it.pic === pic) it.m.scale.x = it.height * (img.width / img.height);
  });
  return m;
}

/** stand a painted picture at (x, z), `height` tall, with a shadow `shadow` wide (0 for none) */
export function billboard(parent: THREE.Object3D, pic: string, x: number, z: number, height: number, shadow = height * 0.28) {
  const m = new THREE.Mesh(plane, material(pic));
  m.scale.set(height * (aspect.get(pic) ?? 0.7), height, 1);
  m.position.set(x, 0, z); m.name = pic;
  parent.add(m);
  items.push({ m, height, pic });
  if (shadow > 0) {
    const s = new THREE.Mesh(shadowGeo, shadowMat);
    s.scale.set(shadow, 1, shadow * 0.8); s.position.set(x, 0.03, z); s.renderOrder = -1;
    parent.add(s);
  }
  return m;
}

const tint = new THREE.Color(), night = new THREE.Color('#7d86c8');
/** turn every picture to face the camera, and dim them at night */
export function updateBillboards(cam: THREE.Vector3, nightness: number) {
  tint.set('#ffffff').lerp(night, nightness * 0.55).multiplyScalar(1 - nightness * 0.3);
  for (const m of mats.values()) m.color.copy(tint);
  for (const { m } of items) {
    if (!m.visible) continue;
    m.rotation.y = Math.atan2(cam.x - m.position.x, cam.z - m.position.z);
  }
}
