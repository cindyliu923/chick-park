import * as THREE from 'three';
import { toon } from './chick';
import { FONT } from './fx';

// Boxing gloves (worn in the 泰拳 gym).

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
function rod(g: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material, seg = 8) {
  const d = b.clone().sub(a), o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), seg), m);
  o.position.copy(a).add(b).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); o.castShadow = true; g.add(o); return o;
}
function mesh(g: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) {
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; g.add(o); return o;
}
function text(t: string, w: number, h: number, bg: string, fg: string) {
  const c = document.createElement('canvas'); c.width = Math.round(w * 160); c.height = Math.round(h * 160);
  const x = c.getContext('2d')!; x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `900 ${Math.round(c.height * 0.62)}px ${FONT}`;
  x.fillText(t, c.width / 2, c.height / 2 + 2, c.width - 16);
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tx }));
}

/** a boxing glove: the fist, a thumb, the cuff and its white band (right hand; mirror with x) */
export function gloveModel(color = '#d8262e') {
  const g = new THREE.Group();
  const m = new THREE.MeshPhongMaterial({ color, shininess: 70, specular: '#ffd0d0' });
  const fist = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), m); fist.scale.set(1, 1.05, 1.25); fist.position.z = 0.03; g.add(fist);
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.08, 4, 8), m); thumb.position.set(-0.1, -0.02, 0.06); thumb.rotation.z = 0.6; g.add(thumb);
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.12, 14), m); cuff.rotation.x = Math.PI / 2; cuff.position.z = -0.13; g.add(cuff);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.03, 14), toon('#ffffff')); band.rotation.x = Math.PI / 2; band.position.z = -0.17; g.add(band);
  return g;
}
