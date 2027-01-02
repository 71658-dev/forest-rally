// What the camera sees, worked out once for each picture. Stones, grass and trees are set out anew around the camera all the time: with this they leave out what lies beside the picture. The graphics chip would work out every corner of those things only to find that none of them shows.
import * as T from 'three';

const M = new T.Matrix4(), F = new T.Frustum(), V = () => new T.Vector3();
export const SIGHT = {
  zoom: 1, // how much larger things look than through the usual lens
  at: V(), dir: V(), // where the camera is, and which way it looks
  look(cam) { cam.updateMatrixWorld(); F.setFromProjectionMatrix(M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); this.zoom = cam.projectionMatrix.elements[5] / 1.8; this.at.copy(cam.position); cam.getWorldDirection(this.dir); },
  // Has it gone on by so many metres or turned by so many radians since the last time this was true? was: an object in which that is kept. What is set out anew only then needs room to the sides for as much
  moved(was, far, turn) { if (was.at && was.at.distanceToSquared(this.at) < far * far && was.dir.dot(this.dir) > Math.cos(turn) && Math.abs(was.zoom / this.zoom - 1) < turn) return false; (was.at ||= V()).copy(this.at); (was.dir ||= V()).copy(this.dir); was.zoom = this.zoom; return true; },
  // Something upright that reaches from y to y + h, with r metres around it
  sees(x, y, z, r, h = 0) { const P = F.planes; for (let i = 0; i < 6; i++) { const { normal: n, constant: c } = P[i]; if (n.x * x + n.y * (n.y > 0 ? y + h : y) + n.z * z + c < -r) return false; } return true; }
};
