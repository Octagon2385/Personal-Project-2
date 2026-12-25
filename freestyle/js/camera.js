// One camera for everything: the raised view, the flat chart and the lettering on top all use it.
(() => {
  'use strict';
  const { HL } = window;
  const { clamp, lerp } = HL.math;
  const { SHEET } = HL.harbour;
  const LENS = 1 / Math.tan((30 * Math.PI) / 360);
  const EDGE = 250;

  const cam = {
    x: 5600, y: 3000, scale: 0.16, pitch: 0, bearing: 0, // scale: pixels per metre at the centre
    width: 1, height: 1,
    inset: { top: 0, right: 0, bottom: 0, left: 0 },
    matrix: new Float32Array(16), eye: [0, 0, 1], distance: 1, forward: [0, 0, -1], right: [1, 0, 0], up: [0, -1, 0],
  };

  cam.update = () => {
    const { width: w, height: h, inset, pitch, bearing } = cam;
    const d = ((h / 2) * LENS) / cam.scale;
    const [sp, cp, sb, cb] = [Math.sin(pitch), Math.cos(pitch), Math.sin(bearing), Math.cos(bearing)];
    const eye = [cam.x + d * sp * sb, cam.y + d * sp * cb, d * cp];
    const f = [-sp * sb, -sp * cb, -cp];
    const r = [cb, -sb, 0];
    const u = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]];
    const ox = (inset.left + (w - inset.left - inset.right) / 2) / w * 2 - 1;
    const oy = 1 - ((inset.top + (h - inset.top - inset.bottom) / 2) / h) * 2;
    const near = d * 0.12;
    const far = d * 14 + 4000;
    const A = (far + near) / (far - near);
    const B = (-2 * far * near) / (far - near);
    const X = LENS / (w / h);
    const m = cam.matrix;
    const dot = (a) => -(a[0] * eye[0] + a[1] * eye[1] + a[2] * eye[2]);
    const [er, eu, ef] = [dot(r), dot(u), dot(f)];
    for (let i = 0; i < 3; i++) {
      m[i * 4] = X * r[i] + ox * f[i];
      m[i * 4 + 1] = LENS * u[i] + oy * f[i];
      m[i * 4 + 2] = A * f[i];
      m[i * 4 + 3] = f[i];
    }
    m[12] = X * er + ox * ef;
    m[13] = LENS * eu + oy * ef;
    m[14] = A * ef + B;
    m[15] = ef;
    Object.assign(cam, { eye, forward: f, right: r, up: u, distance: d, ox, oy, near, far });
  };

  // World to screen. `depth` is the distance along the view; `size` is pixels per metre there.
  cam.project = (x, y, z = 0) => {
    const m = cam.matrix;
    const w = m[3] * x + m[7] * y + m[11] * z + m[15];
    if (w < cam.near) return null;
    const px = ((m[0] * x + m[4] * y + m[8] * z + m[12]) / w * 0.5 + 0.5) * cam.width;
    const py = (0.5 - ((m[1] * x + m[5] * y + m[9] * z + m[13]) / w) * 0.5) * cam.height;
    return { x: px, y: py, depth: w, size: (cam.scale * cam.distance) / w };
  };

  // Screen to the water's surface.
  cam.ground = (px, py, z = 0) => {
    const { eye, forward: f, right: r, up: u } = cam;
    const nx = ((px / cam.width) * 2 - 1 - cam.ox) / (LENS / (cam.width / cam.height));
    const ny = (1 - (py / cam.height) * 2 - cam.oy) / LENS;
    const d = [0, 1, 2].map((i) => f[i] + r[i] * nx + u[i] * ny);
    const t = d[2] < -0.05 ? (z - eye[2]) / d[2] : 40000;
    return { x: eye[0] + d[0] * t, y: eye[1] + d[1] * t };
  };

  cam.centre = () => ({
    x: cam.inset.left + (cam.width - cam.inset.left - cam.inset.right) / 2,
    y: cam.inset.top + (cam.height - cam.inset.top - cam.inset.bottom) / 2,
  });

  cam.minScale = () => {
    const w = cam.width - cam.inset.left - cam.inset.right;
    const h = cam.height - cam.inset.top - cam.inset.bottom;
    return Math.max(w / (SHEET.w - 2 * EDGE), h / (SHEET.h - 2 * EDGE)) * lerp(1, 0.82, Math.sin(cam.pitch));
  };
  cam.MAX = 3;
  // Keep the view on the chart.
  cam.keep = (c = cam) => {
    c.scale = clamp(c.scale, cam.minScale(), cam.MAX);
    const w = (cam.width - cam.inset.left - cam.inset.right) / 2 / c.scale;
    const h = (cam.height - cam.inset.top - cam.inset.bottom) / 2 / c.scale / Math.max(0.5, Math.cos(c.pitch));
    const mx = Math.min(w, SHEET.w / 2);
    const my = Math.min(h, SHEET.h / 2);
    c.x = clamp(c.x, mx, SHEET.w - mx);
    c.y = clamp(c.y, my, SHEET.h - my);
  };

  HL.camera = cam;
})();
