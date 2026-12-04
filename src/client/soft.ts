import * as THREE from 'three';

/**
 * A cone with a softly rounded tip (and a gently rounded base edge), in place of
 * THREE.ConeGeometry for roofs, spires, lantern caps and parasols, so nothing in the park
 * looks needle-sharp. Same arguments and orientation as ConeGeometry.
 */
export function softCone(radius = 1, height = 1, radialSegments = 32, _heightSegments = 1, openEnded = false, thetaStart = 0, thetaLength = Math.PI * 2) {
  const pts: THREE.Vector2[] = [];
  const h = height, r = radius, k = 0.28; // the top 28% of the slope becomes a rounded cap
  if (!openEnded) pts.push(new THREE.Vector2(0, -h / 2));
  // a small roll at the rim
  const lip = Math.min(r, h) * 0.04;
  pts.push(new THREE.Vector2(r - lip, -h / 2), new THREE.Vector2(r, -h / 2 + lip * 0.6));
  const steps = 10;
  for (let i = 1; i <= steps; i++) {
    const t = (i / steps) * (1 - k);
    pts.push(new THREE.Vector2(r * (1 - t), -h / 2 + h * t));
  }
  // the rounded cap: the slope bends over into a dome instead of meeting at a point
  const capR = r * k, capH = h * k * 0.75, base = -h / 2 + h * (1 - k);
  for (let i = 1; i <= 8; i++) {
    const s = i / 8, a = s * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.max(0, capR * Math.cos(a)), base + capH * Math.sin(a)));
  }
  // LatheGeometry wants the profile from bottom to top around +y, like the cone
  const geo = new THREE.LatheGeometry(pts, Math.max(3, radialSegments), thetaStart, thetaLength);
  return geo;
}
