// Every `import ... from 'three'` in the game comes here (vite.config.ts points 'three' at this
// file): all of three.js as it is, except the round shapes, which get as many sides as their size
// needs and no more. A bead 3 cm across was being made with as many faces as a beach ball; at
// the distance anyone sees it from, 6 sides look exactly as round as 16 and cost a fraction to
// build, send to the graphics card and draw. Big shapes (half a metre and up) keep what they
// asked for.
import * as T from 'three-real';
export * from 'three-real';

/** the most sides worth giving a round thing of this radius (in metres) */
function around(r: number) {
  r = Math.abs(r);
  return r < 0.03 ? 6 : r < 0.06 ? 8 : r < 0.12 ? 10 : r < 0.2 ? 14 : r < 0.35 ? 18 : r < 0.6 ? 24 : Infinity;
}
const cap = (asked: number | undefined, fallback: number, most: number, least = 3) => Math.max(Math.min(least, asked ?? fallback), Math.min(asked ?? fallback, most));

export class SphereGeometry extends T.SphereGeometry {
  constructor(radius = 1, w = 32, h = 16, phiStart?: number, phiLength?: number, thetaStart?: number, thetaLength?: number) {
    const a = around(radius);
    super(radius, cap(w, 32, a), cap(h, 16, Math.ceil(a * 0.75), 2), phiStart, phiLength, thetaStart, thetaLength);
  }
}
export class CylinderGeometry extends T.CylinderGeometry {
  constructor(radiusTop = 1, radiusBottom = 1, height = 1, radial = 32, heightSegs?: number, open?: boolean, thetaStart?: number, thetaLength?: number) {
    super(radiusTop, radiusBottom, height, cap(radial, 32, around(Math.max(Math.abs(radiusTop), Math.abs(radiusBottom)))), heightSegs, open, thetaStart, thetaLength);
  }
}
export class ConeGeometry extends T.ConeGeometry {
  constructor(radius = 1, height = 1, radial = 32, heightSegs?: number, open?: boolean, thetaStart?: number, thetaLength?: number) {
    super(radius, height, cap(radial, 32, around(radius)), heightSegs, open, thetaStart, thetaLength);
  }
}
export class CircleGeometry extends T.CircleGeometry {
  constructor(radius = 1, segments = 32, thetaStart?: number, thetaLength?: number) {
    super(radius, cap(segments, 32, around(radius)), thetaStart, thetaLength);
  }
}
export class TorusGeometry extends T.TorusGeometry {
  constructor(radius = 1, tube = 0.4, radial = 12, tubular = 48, arc?: number) {
    super(radius, tube, cap(radial, 12, around(tube)), cap(tubular, 48, Math.max(8, around(radius) * 1.5)), arc);
  }
}
export class CapsuleGeometry extends T.CapsuleGeometry {
  constructor(radius = 1, height = 1, capSegs = 4, radial = 8, heightSegs?: number) {
    const a = around(radius);
    super(radius, height, cap(capSegs, 4, Math.max(2, Math.ceil(a / 4)), 1), cap(radial, 8, a), heightSegs);
  }
}
export class LatheGeometry extends T.LatheGeometry {
  constructor(points?: T.Vector2[], segments = 12, phiStart?: number, phiLength?: number) {
    const r = points ? points.reduce((m, p) => Math.max(m, Math.abs(p.x)), 0) : 1;
    super(points, cap(segments, 12, around(r)), phiStart, phiLength);
  }
}
