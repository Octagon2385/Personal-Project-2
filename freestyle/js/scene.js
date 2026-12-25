// The raised harbour, drawn with WebGL 2. No libraries.
// HL.scene.start(canvas) returns false when WebGL 2 is missing; the page then uses flat.js.
(() => {
  'use strict';
  const { HL, PORT } = window;
  const { clamp, lerp, seeded, toShape } = HL.math;
  const H = HL.harbour;
  const { grid } = H;
  const AREA = { x: -grid.pad, y: -grid.pad, w: (grid.nx - 1) * grid.cell, h: (grid.ny - 1) * grid.cell };

  /* ---------- light through the day, by the height of the sun in degrees ---------- */
  const SKY = [
    // height, ambient, sun, sky above, horizon
    [-34, [0.1, 0.155, 0.28], [0.06, 0.085, 0.14], [0.05, 0.09, 0.19], [0.09, 0.15, 0.27]],
    [-9, [0.12, 0.175, 0.31], [0.05, 0.075, 0.12], [0.07, 0.12, 0.25], [0.16, 0.2, 0.34]],
    [-4, [0.25, 0.28, 0.45], [0, 0, 0], [0.18, 0.23, 0.42], [0.52, 0.38, 0.46]],
    [0, [0.41, 0.49, 0.65], [0.36, 0.22, 0.13], [0.42, 0.52, 0.74], [0.98, 0.68, 0.5]],
    [6, [0.47, 0.565, 0.72], [0.54, 0.39, 0.21], [0.56, 0.71, 0.89], [1, 0.82, 0.64]],
    [16, [0.58, 0.63, 0.73], [0.46, 0.41, 0.33], [0.62, 0.78, 0.93], [0.93, 0.93, 0.92]],
    [34, [0.6, 0.66, 0.74], [0.45, 0.41, 0.35], [0.58, 0.78, 0.95], [0.88, 0.95, 1]],
  ];
  function light(h) {
    const sun = HL.desk.sun(h);
    let i = 0;
    while (i < SKY.length - 2 && sun.height > SKY[i + 1][0]) i++;
    const t = clamp((sun.height - SKY[i][0]) / (SKY[i + 1][0] - SKY[i][0]), 0, 1);
    const mix = (k) => SKY[i][k].map((v, n) => lerp(v, SKY[i + 1][k][n], t));
    const moon = sun.height < -4;
    const up = (moon ? 42 : Math.max(sun.height, 11)) * (Math.PI / 180);
    const az = moon ? (205 * Math.PI) / 180 : sun.azimuth;
    return { ...sun, ambient: mix(1), sun: mix(2), sky: mix(3), horizon: mix(4),
      dir: [Math.sin(az) * Math.cos(up), -Math.cos(az) * Math.cos(up), Math.sin(up)] };
  }
  // Weather that passes: rain on Thursday afternoon, fog early on Friday.
  const WEATHER = [{ kind: 'rain', from: 8.4, to: 12.2 }, { kind: 'fog', from: 21.4, to: 25.4 }];
  const weather = (h) => {
    const strength = (w) => HL.math.smooth(w.from, w.from + 0.9, h) * HL.math.smooth(w.to, w.to - 0.9, h);
    return { rain: strength(WEATHER[0]), fog: strength(WEATHER[1]) };
  };

  /* ---------- shaders ---------- */
  const COMMON = `#version 300 es
  precision highp float;
  precision highp sampler2DShadow;
  uniform mat4 uView; uniform mat4 uLight;
  uniform vec3 uEye, uSun, uSunCol, uAmb, uSky, uHorizon;
  uniform float uNight, uTide, uSeconds, uFog, uRain, uShadowOn, uTexel;
  uniform vec2 uHaze;
  uniform vec4 uArea;
  uniform sampler2D uBed, uPaint, uGlow, uWaves;
  uniform sampler2DShadow uShadow;
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  vec2 areaUV(vec2 w) { return (w - uArea.xy) / uArea.zw; }
  float shade(vec3 p, vec3 n) {
    if (uShadowOn < 0.5) return 1.0;
    vec4 q = uLight * vec4(p + n * uTexel * 1.6, 1.0);
    vec3 c = q.xyz * 0.5 + 0.5;
    if (c.x < 0.0 || c.y < 0.0 || c.x > 1.0 || c.y > 1.0 || c.z > 1.0) return 1.0;
    float t = 1.0 / float(textureSize(uShadow, 0).x);
    c.z -= 0.0012;
    float s = texture(uShadow, c + vec3(-0.6, -0.9, 0.0) * t * 1.2) + texture(uShadow, c + vec3(0.9, -0.5, 0.0) * t * 1.2)
      + texture(uShadow, c + vec3(0.5, 0.9, 0.0) * t * 1.2) + texture(uShadow, c + vec3(-0.9, 0.5, 0.0) * t * 1.2);
    float edge = smoothstep(0.5, 0.44, max(abs(c.x - 0.5), abs(c.y - 0.5)));
    return mix(1.0, s * 0.25, edge);
  }
  float cloud(vec2 w) {
    vec2 u = w / 7200.0 + vec2(uSeconds * 0.0011, uSeconds * 0.0004);
    float c = texture(uWaves, u).b * 0.62 + texture(uWaves, u * 2.3 + 0.4).b * 0.38;
    return smoothstep(0.5, 0.72, c) * (1.0 - uNight);
  }
  vec3 lit(vec3 p, vec3 n, float ao) {
    float s = shade(p, n);
    float d = clamp(dot(n, uSun) / max(uSun.z, 0.3), 0.0, 1.7);
    float sky = 0.72 + 0.28 * n.z;
    return uAmb * sky * ao + uSunCol * d * s * (1.0 - 0.42 * cloud(p.xy)) * (1.0 - 0.7 * uRain);
  }
  vec3 lamps(vec2 w) { float g = texture(uGlow, areaUV(w)).r; return vec3(1.0, 0.72, 0.4) * g * 1.25 * uNight; }
  vec3 air(vec3 col, vec3 p) {
    float far = length(p - uEye);
    vec3 haze = mix(uHorizon, uSky, 0.35);
    col = mix(col, haze, smoothstep(uHaze.x, uHaze.y, far) * 0.92);
    float bank = texture(uWaves, p.xy / 5200.0 + vec2(uSeconds * 0.0016, 0.0)).b * 0.7 + texture(uWaves, p.xy / 1700.0 - vec2(uSeconds * 0.0021, uSeconds * 0.001)).b * 0.5;
    float f = uFog * smoothstep(0.3, 0.95, bank) * 0.8 * exp(-max(p.z - 6.0, 0.0) / 34.0);
    col = mix(col, mix(uAmb * 1.25, uHorizon, 0.25), f);
    return mix(col, uAmb * vec3(0.98, 1.0, 1.02), uRain * 0.16);
  }`;

  const GROUND_V = `${COMMON}
  in vec3 aPos; out vec3 vPos;
  void main() { vPos = vec3(aPos.xy, max(aPos.z, uTide)); gl_Position = uView * vec4(vPos, 1.0); }`;

  const GROUND_F = `${COMMON}
  uniform float uInk, uReveal, uDetail; uniform vec2 uAway, uCentre;
  in vec3 vPos; out vec4 oCol;
  // Smooth heights: a cubic filter made of four taps.
  vec2 bed(vec2 uv) {
    vec2 size = vec2(textureSize(uBed, 0));
    vec2 p = uv * size - 0.5; vec2 f = fract(p); p -= f;
    vec2 f2 = f * f, f3 = f2 * f;
    vec2 w0 = f2 - 0.5 * (f3 + f), w1 = 1.5 * f3 - 2.5 * f2 + 1.0, w3 = 0.5 * (f3 - f2), w2 = 1.0 - w0 - w1 - w3;
    vec2 b0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0, b1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0;
    vec2 b3 = f3 / 6.0, b2 = 1.0 - b0 - b1 - b3;
    vec2 g0 = b0 + b1, g1 = b2 + b3;
    vec2 h0 = (p - 0.5 + b1 / g0) / size, h1 = (p + 1.5 + b3 / g1) / size;
    return (texture(uBed, vec2(h0.x, h0.y)).rg * g0.x + texture(uBed, vec2(h1.x, h0.y)).rg * g1.x) * g0.y
      + (texture(uBed, vec2(h0.x, h1.y)).rg * g0.x + texture(uBed, vec2(h1.x, h1.y)).rg * g1.x) * g1.y;
  }
  vec3 band(vec3 a, vec3 b, float at, float d, float w) { return mix(a, b, smoothstep(at - w, at + w, d)); }
  float line(float v, float at, float w, float t) { return 1.0 - smoothstep(t * 0.5, t * 0.5 + 1.0, abs(v - at) / w); }
  void main() {
    vec2 w = vPos.xy;
    vec2 uv = areaUV(w);
    vec2 here = bed(uv);
    float z = here.x;
    vec4 paint = texture(uPaint, uv);
    float edge = max(fwidth(paint.r), 0.02);
    float land = smoothstep(0.5 - edge, 0.5 + edge, paint.r);
    float ao = 1.0 - texture(uGlow, uv).g * 0.34;
    vec3 view = normalize(uEye - vPos);
    vec3 col = vec3(0.0);
    float ink = uInk * smoothstep(uReveal, uReveal - 500.0, distance(w, uCentre));

    if (land < 0.999) {
      float swash = (texture(uWaves, w / 260.0 + uSeconds * vec2(0.008, 0.004)).b - 0.5) * 0.16 * uDetail;
      float d = uTide - z + swash;
      float fw = max(fwidth(z), 0.004);
      // Water, banded by the depth there is right now.
      vec3 c = mix(vec3(0.36, 0.67, 0.80), vec3(0.45, 0.75, 0.88), smoothstep(0.0, 2.0, d));
      c = band(c, vec3(0.57, 0.81, 0.915), 2.0, d, fw);
      c = band(c, vec3(0.69, 0.87, 0.945), 5.0, d, fw);
      c = mix(c, vec3(0.75, 0.90, 0.96), smoothstep(6.0, 10.0, d) * 0.6);
      c = band(c, vec3(0.825, 0.93, 0.968), 10.0, d, fw);
      c = mix(c, vec3(0.90, 0.965, 0.99), smoothstep(11.0, 22.0, d));
      // Waves: three sheets of ripples sliding over each other.
      vec2 t = vec2(uSeconds);
      // Each sheet is turned by its own angle, so the pattern never lines up with itself.
      vec2 w1 = mat2(0.829, 0.559, -0.559, 0.829) * w, w2 = mat2(-0.454, 0.891, -0.891, -0.454) * w, w3 = mat2(0.978, -0.208, 0.208, 0.978) * w;
      vec3 a = texture(uWaves, w1 / 613.0 + t * vec2(0.0042, 0.0014)).rgb;
      vec3 b = texture(uWaves, w2 / 227.0 - t * vec2(0.007, 0.0035)).rgb;
      vec3 e = texture(uWaves, w3 / 61.0 + t * vec2(-0.013, 0.017)).rgb;
      // Gusts roughen some water and leave other water smooth.
      float gust = smoothstep(0.3, 0.75, texture(uWaves, w2 / 4300.0 + t * 0.0007).b * 0.65 + texture(uWaves, w1 / 1570.0 - t * 0.0013).b * 0.35);
      float rough = 1.0 + 0.8 * uRain;
      vec2 slope = ((a.xy - 0.5) * 0.22 + (b.xy - 0.5) * mix(0.2, 0.26, uDetail) + (e.xy - 0.5) * 0.85 * uDetail) * rough * (0.55 + 0.75 * gust);
      vec3 n = normalize(vec3(slope * 0.42, 1.0));
      float s = shade(vPos, vec3(0.0, 0.0, 1.0)) * (1.0 - 0.42 * cloud(w));
      float facing = dot(n, uSun) / max(uSun.z, 0.3);
      // Close up it is sea rather than paper: bluer, with fine chop.
      vec3 f = texture(uWaves, w1 / 19.0 - t * vec2(0.021, 0.012)).rgb;
      c = mix(c, c * vec3(0.66, 0.84, 0.92), uDetail * 0.85);
      c *= 0.955 + 0.06 * gust + ((e.b - 0.5) * 0.12 + (f.b - 0.5) * 0.1 * smoothstep(0.5, 1.0, uDetail)) * uDetail;
      vec3 water = c * (uAmb + uSunCol * s * mix(1.0, facing, 0.55) * (1.0 - 0.7 * uRain));
      // The sky lies on the water, and the sun breaks up in it.
      vec3 r = reflect(-view, n); r.z = abs(r.z);
      float fres = 0.05 + 0.75 * pow(1.0 - max(dot(view, n), 0.0), 3.2);
      vec3 sky = mix(uHorizon, uSky, smoothstep(0.02, 0.62, r.z));
      float toSun = max(dot(r, normalize(uSun)), 0.0);
      sky += uSunCol * (pow(toSun, 9.0) * 0.75 + pow(toSun, 60.0) * 1.6);
      water = mix(water, sky, fres);
      vec3 hv = normalize(uSun + view);
      vec3 steep = normalize(vec3(slope * 1.25, 1.0));
      float spark = pow(max(dot(steep, hv), 0.0), 190.0);
      water += uSunCol * spark * 2.6 * s * (1.0 - uRain);
      // Lamps on shore draw long streaks towards you.
      if (uNight > 0.02) {
        float streak = 0.0;
        for (int i = 0; i < 9; i++) {
          float k = float(i) + hash(gl_FragCoord.xy) * 0.6;
          vec2 q = w + uAway * k * 30.0 + slope * (30.0 + k * 34.0);
          streak += texture(uGlow, areaUV(q)).r * (1.0 - k / 10.0);
        }
        water += vec3(1.0, 0.68, 0.36) * streak * 0.42 * uNight * (0.65 + 0.7 * e.b);
      }
      // Rain rings.
      if (uRain > 0.01) { vec2 g = w / 9.0; float h = hash(floor(g)); float ring = abs(length(fract(g) - 0.5) - fract(uSeconds * 1.3 + h) * 0.5); water += uRain * 0.16 * uDetail * smoothstep(0.05, 0.0, ring) * step(0.72, hash(floor(g) + floor(uSeconds * 1.3 + h))); }
      // Drying banks: sage green, darker where still wet, a lip of foam at the edge.
      float grain = mix(0.5, texture(uWaves, w3 / 47.0).b, 0.25 + 0.75 * uDetail) * 0.7 + texture(uWaves, w1 / 1330.0).b * 0.3;
      vec3 sand = mix(vec3(0.60, 0.745, 0.50), vec3(0.735, 0.81, 0.60), smoothstep(0.0, 1.6, -d)) * (0.94 + 0.12 * grain);
      sand = mix(vec3(0.42, 0.60, 0.46), sand, smoothstep(0.0, 0.28, -d));
      float runnel = smoothstep(0.62, 0.7, texture(uWaves, w / 300.0 + vec2(z * 0.05, 0.0)).b) * smoothstep(1.3, 0.2, -d);
      sand = mix(sand, sand * 0.86, runnel);
      sand *= uAmb + uSunCol * s * (1.0 + (grain - 0.5) * 0.3);
      float dry = smoothstep(fw * 0.7, -fw * 0.7, d);
      float foam = smoothstep(0.34, 0.02, abs(d - 0.05)) * smoothstep(0.42, 0.62, texture(uWaves, w / 34.0 + t * 0.012).b + 0.14) * 0.75;
      foam *= mix(0.12, 1.0, uDetail);
      water = mix(water, (uAmb + uSunCol) * vec3(1.0), foam * (1.0 - dry) * 0.8);
      col = mix(water, sand, dry);
      // Printed contours stay where the chart put them.
      float deep = -z;
      float l = max(line(deep, 2.0, fw, 0.5) * 0.5, max(line(deep, 5.0, fw, 0.8), max(line(deep, 10.0, fw, 0.8), max(line(deep, 15.0, fw, 0.5) * 0.6, line(deep, 20.0, fw, 0.8) * 0.8))));
      l = max(l, line(z, 0.0, fw, 0.5) * 0.45);
      vec3 pen = mix(vec3(0.16, 0.42, 0.62), vec3(0.50, 0.74, 0.92), uNight);
      col = mix(col, pen, l * ink * mix(0.42, 0.34, uNight) * smoothstep(1.6, 0.4, fw));
      col += lamps(w) * mix(c, sand, dry) * 0.5;
    }
    if (land > 0.001) {
      vec2 px = vec2(uArea.z, 0.0) / uArea.zw * (24.0 / uArea.z), py = vec2(0.0, 24.0 / uArea.w);
      float hx = bed(uv + px).y - bed(uv - px).y, hy = bed(uv + py).y - bed(uv - py).y;
      vec3 n = normalize(vec3(-hx, -hy, 34.0));
      float field = texture(uWaves, w / 900.0).b, fine = texture(uWaves, w / 120.0).b;
      float up = here.y;
      vec3 c = mix(vec3(0.945, 0.845, 0.565), vec3(0.905, 0.835, 0.62), field);
      c = mix(c, vec3(0.80, 0.82, 0.59), smoothstep(22.0, 95.0, up + (field - 0.5) * 60.0) * 0.75);
      c *= 0.965 + 0.07 * fine;
      c = mix(c, vec3(0.90, 0.885, 0.835), paint.b);
      c = mix(c, vec3(0.985, 0.965, 0.90), paint.g);
      float shoreline = smoothstep(0.86, 0.5, paint.r);
      float hw = max(fwidth(up), 0.01);
      float step20 = abs(fract(up / 15.0 - 0.5) - 0.5) * 15.0;
      float hl = (1.0 - smoothstep(0.3, 1.3, step20 / hw)) * step(7.0, up) * smoothstep(1.8, 0.5, hw / 2.0);
      c = mix(c, vec3(0.66, 0.50, 0.28), hl * 0.42 * ink);
      vec3 l = lit(vPos, n, ao);
      vec3 ground = c * l + c * lamps(w) * 1.1;
      ground = mix(ground, mix(vec3(0.07, 0.15, 0.25), vec3(0.45, 0.62, 0.78), uNight), smoothstep(edge * 2.2 + 0.03, 0.0, abs(paint.r - 0.5)) * 0.0 + shoreline * 0.0);
      col = mix(col, ground, land);
    }
    oCol = vec4(air(col, vPos), 1.0);
  }`;

  const SOLID_V = `${COMMON}
  uniform mat4 uModel; uniform vec3 uCargo; // progress, comes back, on or off
  in vec3 aPos; in vec3 aNormal; in vec4 aColour; in vec2 aExtra;
  out vec3 vPos, vLocal, vNormal, vLocalN; flat out float vMat; out vec3 vCol; flat out vec2 vExtra;
  void main() {
    vec3 p = aPos; vMat = floor(aColour.a * 255.0 + 0.5);
    if (vMat > 1.5 && vMat < 2.5 && uCargo.z > 0.5) {
      // Stacks come off bay by bay, then the new cargo goes on.
      float q = uCargo.x * 2.0;
      float off = 1.0 - smoothstep(aExtra.x * 0.94, aExtra.x * 0.94 + 0.06, q);
      float on = uCargo.y * smoothstep(aExtra.x * 0.94, aExtra.x * 0.94 + 0.06, q - 1.0);
      p.z = aExtra.y + (p.z - aExtra.y) * max(max(off, on), 0.012);
    }
    vec4 world = uModel * vec4(p, 1.0);
    vPos = world.xyz; vLocal = p; vLocalN = aNormal; vNormal = mat3(uModel) * aNormal; vCol = aColour.rgb; vExtra = aExtra;
    gl_Position = uView * world;
  }`;

  const SOLID_F = `${COMMON}
  uniform float uDetail;
  in vec3 vPos, vLocal, vNormal, vLocalN; flat in float vMat; in vec3 vCol; flat in vec2 vExtra; out vec4 oCol;
  vec3 paintOf(float h) {
    return h < 0.18 ? vec3(0.08, 0.27, 0.63) : h < 0.34 ? vec3(0.80, 0.14, 0.19) : h < 0.52 ? vec3(0.94, 0.92, 0.87) : h < 0.64 ? vec3(0.95, 0.70, 0.15) : h < 0.8 ? vec3(0.13, 0.44, 0.48) : vec3(0.15, 0.21, 0.31);
  }
  void main() {
    vec3 n = normalize(vNormal);
    vec3 c = vCol; vec3 glow = vec3(0.0);
    float fine = clamp(1.4 - length(fwidth(vLocal)) * 0.9, 0.0, 1.0);
    if (vMat > 0.5 && vMat < 1.5) {
      // Windows: glass by day, some of them lit by night.
      vec2 along = abs(vLocalN.x) > abs(vLocalN.y) ? vLocal.yz : vLocal.xz;
      vec2 cell = along / vec2(3.4, 3.1);
      vec2 g = fract(cell); float k = hash(floor(cell) + floor(vLocalN.xy * 7.0));
      float win = step(abs(vLocalN.z), 0.5) * smoothstep(0.2, 0.26, g.x) * smoothstep(0.82, 0.76, g.x) * smoothstep(0.3, 0.36, g.y) * smoothstep(0.8, 0.74, g.y);
      float mean = 0.24 * step(abs(vLocalN.z), 0.5);
      win = mix(mean, win, fine);
      c = mix(c, vec3(0.34, 0.48, 0.60), win * 0.62 * (1.0 - uNight));
      glow = vec3(1.0, 0.76, 0.42) * win * uNight * mix(0.5, step(0.45, k) * (0.5 + 0.7 * k), fine) * 1.25;
    } else if (vMat > 1.5 && vMat < 2.5) {
      vec2 seat = floor(vLocal.xy / 7.0 + 0.5);
      if (abs(vLocalN.z) < 0.5) {
        float tier = floor((vLocal.z - vExtra.y) / 2.6);
        float h = hash(vec2(tier + seat.x * 3.1, seat.y * 1.7 + vExtra.x * 9.0));
        c = mix(c, paintOf(h), step(0.35, fract(h * 7.3)));
        float rib = abs(fract((abs(vLocalN.x) > 0.5 ? vLocal.y : vLocal.x) / 0.6) - 0.5);
        float gap = smoothstep(0.0, 0.05, fract((vLocal.z - vExtra.y) / 2.6)) * smoothstep(1.0, 0.95, fract((vLocal.z - vExtra.y) / 2.6));
        c *= mix(0.92, (0.86 + 0.2 * rib) * (0.65 + 0.35 * gap), fine);
      } else c *= mix(1.0, 0.92 + 0.14 * step(0.5, fract(vLocal.y / 2.45)), fine);
    }
    vec3 l = lit(vPos, n, 0.86 + 0.14 * smoothstep(0.0, 14.0, vPos.z));
    vec3 col = c * l + glow;
    col += c * lamps(vPos.xy) * (0.55 + 0.45 * n.z) * smoothstep(70.0, 14.0, vPos.z) * 1.1;
    // A clean rim of sky light makes shapes read from above.
    vec3 view = normalize(uEye - vPos);
    col += uSky * pow(1.0 - max(dot(view, n), 0.0), 4.0) * 0.12;
    oCol = vec4(air(col, vPos), 1.0);
  }`;

  const DEPTH_V = `#version 300 es
  precision highp float;
  uniform mat4 uLight, uModel; uniform vec3 uCargo; in vec3 aPos; in vec4 aColour; in vec2 aExtra;
  void main() {
    vec3 p = aPos; float m = floor(aColour.a * 255.0 + 0.5);
    if (m > 1.5 && m < 2.5 && uCargo.z > 0.5) {
      float q = uCargo.x * 2.0;
      float off = 1.0 - smoothstep(aExtra.x * 0.94, aExtra.x * 0.94 + 0.06, q);
      float on = uCargo.y * smoothstep(aExtra.x * 0.94, aExtra.x * 0.94 + 0.06, q - 1.0);
      p.z = aExtra.y + (p.z - aExtra.y) * max(max(off, on), 0.012);
    }
    gl_Position = uLight * uModel * vec4(p, 1.0);
  }`;
  const DEPTH_F = `#version 300 es
  precision highp float; void main() {}`;

  const WAKE_V = `${COMMON}
  in vec3 aPos; in vec4 aWake; out vec3 vPos; out vec4 vWake;
  void main() { vPos = vec3(aPos.xy, uTide + 0.12); vWake = aWake; gl_Position = uView * vec4(vPos, 1.0); gl_Position.z -= gl_Position.w * 0.00006; }`;
  const WAKE_F = `${COMMON}
  in vec3 vPos; in vec4 vWake; out vec4 oCol; // across -1..1, metres behind the bow, half width, strength
  void main() {
    float v = vWake.x, d = vWake.y, hw = vWake.z, k = vWake.w;
    float m = abs(v) * hw;
    float fade = exp(-d / 780.0) * smoothstep(0.0, 26.0, d);
    float bub = texture(uWaves, vPos.xy / 38.0 + vec2(0.0, uSeconds * 0.01)).b;
    float churn = smoothstep(vWake.z * 0.5 + 6.0, 0.0, m) * smoothstep(0.32, 0.72, bub + 0.2) * exp(-d / 460.0);
    float arm = smoothstep(16.0 + d * 0.02, 0.0, abs(m - hw * 0.86)) ;
    float feather = 0.5 + 0.5 * sin(d * 0.115 - m * 0.21 + bub * 1.6 - uSeconds * 1.1);
    float waves = arm * mix(0.35, 1.0, feather);
    float swell = smoothstep(1.0, 0.2, abs(v)) * (0.5 + 0.5 * sin(d * 0.075 - uSeconds * 0.9)) * 0.3 * exp(-d / 520.0);
    vec3 light = uAmb + uSunCol;
    float white = clamp(churn * 0.9 + waves * step(0.55, feather) * 0.8, 0.0, 1.0);
    float dark = clamp(waves * (1.0 - feather) * 0.75 + swell, 0.0, 1.0);
    vec3 col = (white * vec3(1.0) + dark * vec3(0.44, 0.70, 0.84)) * light;
    float a = clamp(white + dark, 0.0, 1.0);
    oCol = vec4(col / max(white + dark, 0.001), 1.0) * a * fade * k;
  }`;

  const GLOW_V = `${COMMON}
  uniform float uPixels; // size of a metre in pixels, at distance 1
  in vec4 aLamp; in vec3 aTint; out vec3 vTint; // x, y, z, strength
  void main() {
    gl_Position = uView * vec4(aLamp.xyz, 1.0);
    float px = uPixels / gl_Position.w;
    gl_PointSize = clamp(aLamp.w * 62.0 * px, 5.0 + aLamp.w * 9.0, 420.0);
    gl_Position.z -= gl_Position.w * 0.004;
    vTint = aTint * clamp(0.35 + aLamp.w * 0.5, 0.0, 1.1);
  }`;
  const GLOW_F = `#version 300 es
  precision highp float; in vec3 vTint; out vec4 oCol;
  void main() {
    float r = length(gl_PointCoord - 0.5) * 2.0; if (r > 1.0) discard;
    float halo = pow(1.0 - r, 2.6) * 0.42, core = smoothstep(0.2, 0.04, r);
    oCol = vec4(vTint * halo + (vTint * 0.4 + 0.6 * max(max(vTint.r, vTint.g), vTint.b)) * core, 0.0);
  }`;

  const RAY_V = `${COMMON}
  in vec3 aPos; in vec4 aRay; out vec4 vRay;
  void main() { vRay = aRay; gl_Position = uView * vec4(aPos, 1.0); gl_Position.z -= gl_Position.w * 0.003; }`;
  const RAY_F = `#version 300 es
  precision highp float; in vec4 vRay; out vec4 oCol; void main() { oCol = vec4(vRay.rgb * vRay.a, 0.0); }`;

  const SKY_V = `#version 300 es
  in vec2 aPos; out vec2 vUV; void main() { vUV = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.99999, 1.0); }`;
  const RAIN_F = `#version 300 es
  precision highp float; in vec2 vUV; out vec4 oCol; uniform float uRain, uSeconds, uNight; uniform vec2 uSize;
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  void main() {
    float a = 0.0;
    for (int i = 0; i < 3; i++) {
      float s = 1.0 + float(i) * 0.55;
      vec2 p = vUV * uSize / vec2(15.0 * s, 210.0 * s); p.x += p.y * 0.9; p.y += uSeconds * (3.4 + float(i)) ;
      vec2 c = floor(p); vec2 f = fract(p); float h = hash(c + float(i) * 17.0);
      a += step(0.8, h) * smoothstep(0.12, 0.0, abs(f.x - 0.5)) * smoothstep(0.0, 0.3, f.y) * smoothstep(1.0, 0.7, f.y) * 0.16;
    }
    vec3 c = mix(vec3(0.42, 0.52, 0.62), vec3(0.75, 0.85, 0.95), uNight);
    oCol = vec4(c, 1.0) * a * uRain;
  }`;

  /* ---------- set-up ---------- */
  let gl;
  let quality = 3; // 3 best, 0 plainest
  const programs = {};
  const S = {}; // buffers, textures and models

  function compile(name, vs, fs) {
    const program = gl.createProgram();
    [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(([type, source]) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(`${name}: ${gl.getShaderInfoLog(shader)}`);
      gl.attachShader(program, shader);
    });
    ['aPos', 'aNormal', 'aColour', 'aExtra', 'aWake', 'aLamp', 'aTint', 'aRay'].forEach((a) => gl.bindAttribLocation(program, { aPos: 0, aNormal: 1, aColour: 2, aExtra: 3, aWake: 1, aLamp: 0, aTint: 1, aRay: 1 }[a], a));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`${name}: ${gl.getProgramInfoLog(program)}`);
    const u = {};
    const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) || 0;
    for (let i = 0; i < count; i++) {
      const info = gl.getActiveUniform(program, i);
      u[info.name] = gl.getUniformLocation(program, info.name);
    }
    programs[name] = { program, u };
  }

  function solid(pack) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, pack.buffer, gl.STATIC_DRAW);
    [[0, 3, gl.FLOAT, false, 0], [1, 3, gl.BYTE, true, 12], [2, 4, gl.UNSIGNED_BYTE, true, 16], [3, 2, gl.FLOAT, false, 20]].forEach(([at, n, type, norm, offset]) => {
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, n, type, norm, 28, offset);
    });
    gl.bindVertexArray(null);
    return { vao, count: pack.count };
  }
  function stream(sizes) {
    const vao = gl.createVertexArray();
    const buffer = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    const stride = sizes.reduce((a, b) => a + b, 0) * 4;
    let offset = 0;
    sizes.forEach((n, i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride, offset);
      offset += n * 4;
    });
    gl.bindVertexArray(null);
    return { vao, buffer, size: stride / 4 };
  }
  function fill(target, data, mode) {
    if (!data.length) return;
    gl.bindVertexArray(target.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, target.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW);
    gl.drawArrays(mode, 0, data.length / target.size);
  }

  function texture(unit, wrap, filter = gl.LINEAR) {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return t;
  }
  // A drawing in world metres that becomes a texture.
  function sheet(width, draw) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = Math.round((width * AREA.h) / AREA.w);
    const g = canvas.getContext('2d', { alpha: false });
    g.fillStyle = '#000';
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.scale(canvas.width / AREA.w, canvas.height / AREA.h);
    g.translate(-AREA.x, -AREA.y);
    draw(g);
    return canvas;
  }
  const shape = (g, poly) => { g.beginPath(); poly.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };

  function paintSheet(g) {
    g.fillStyle = '#f00';
    [H.northLand, H.southLand].forEach((p) => { shape(g, p); g.fill(); });
    g.globalCompositeOperation = 'lighter';
    // Hard standing at the terminals.
    g.fillStyle = 'rgb(0,0,235)';
    const area = (q, from, to, near, deep) => {
      const at = (s, off) => [q.a[0] + q.dir[0] * s - q.out[0] * off, q.a[1] + q.dir[1] * s - q.out[1] * off];
      shape(g, [at(from, near), at(to, near), at(to, deep), at(from, deep)]);
      g.fill();
    };
    area(H.quays.east, 4, H.quays.east.length + 4, 0, 372);
    area(H.quays.salt, -4, H.quays.salt.length + 8, 0, 250);
    area(H.quays.ferry, 0, H.quays.ferry.length, 0, 150);
    shape(g, [[5270, 5060], [5930, 5060], [5940, 5290], [5280, 5290]]); g.fill();
    // Roads.
    g.strokeStyle = 'rgb(0,255,0)';
    g.lineJoin = 'round';
    g.lineCap = 'round';
    const road = (points, width) => { const l = HL.math.curve(points, 40); g.lineWidth = width; g.beginPath(); l.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
    road([[8470, 3150], [8590, 2600], [8700, 2050], [8860, 1640], [9120, 1430], [9500, 1200], [10700, 900]], 15);
    road([[8470, 3150], [8800, 3500], [8850, 4000], [8300, 4500], [7600, 4660], [6900, 4760], [6300, 5200], [5600, 5370], [5000, 5480], [4900, 6100], [5100, 7100]], 13);
    road([[8700, 2050], [9200, 2300], [9900, 2500], [10700, 2700]], 11);
    road([[5320, 1500], [5480, 1260], [5700, 1080], [6100, 820], [6500, 520], [6700, -300]], 13);
    road([[5480, 1260], [4700, 1180], [3900, 1000], [3300, 940], [2500, 1020], [2020, 1380], [1300, 1010], [700, 780], [-300, 700]], 10);
    road([[2020, 1380], [2130, 1700]], 7);
    // Painted lanes on the terminals.
    const { east } = H.quays;
    g.lineWidth = 3;
    [54, 66, 332].forEach((off) => { g.beginPath(); [10, east.length].forEach((s, i) => { const p = [east.a[0] + east.dir[0] * s - east.out[0] * off, east.a[1] + east.dir[1] * s - east.out[1] * off]; if (i) g.lineTo(...p); else g.moveTo(...p); }); g.stroke(); });
  }
  function glowSheet(g, lamps, footprints) {
    g.globalCompositeOperation = 'lighter';
    lamps.forEach(([x, y, , k]) => {
      const r = 46 + k * 74;
      const f = g.createRadialGradient(x, y, 0, x, y, r);
      const v = (a) => `rgb(${Math.round(255 * clamp(k * 0.32, 0, 0.6) * a)},0,0)`;
      f.addColorStop(0, v(1)); f.addColorStop(0.3, v(0.5)); f.addColorStop(0.65, v(0.13)); f.addColorStop(1, v(0));
      g.fillStyle = f;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    });
    g.fillStyle = 'rgb(0,150,0)';
    footprints.forEach(([x, y, l, w, turn]) => { g.save(); g.translate(x, y); g.rotate(turn); g.fillRect(-l / 2 - 5, -w / 2 - 5, l + 10, w + 10); g.restore(); });
  }
  // A tile of ripples: slope in red and green, height in blue.
  function waveTile(n) {
    const rand = seeded(5);
    const waves = Array.from({ length: 46 }, () => {
      const f = 1 + Math.floor(rand() ** 1.7 * 15);
      const a = rand() * Math.PI * 2;
      const kx = Math.round(Math.cos(a) * f);
      const ky = Math.round(Math.sin(a) * f);
      return { kx, ky, p: rand() * 7, h: 1 / (Math.hypot(kx, ky) + 1.6) };
    });
    const height = new Float32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) height[j * n + i] = waves.reduce((s, w) => s + w.h * Math.sin(((i * w.kx + j * w.ky) / n) * Math.PI * 2 + w.p), 0);
    let [lo, hi] = [1e9, -1e9];
    height.forEach((v) => { lo = Math.min(lo, v); hi = Math.max(hi, v); });
    const out = new Uint8Array(n * n * 4);
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const at = (x, y) => height[((y + n) % n) * n + ((x + n) % n)];
        const k = (j * n + i) * 4;
        out[k] = clamp(128 + (at(i + 1, j) - at(i - 1, j)) * 190, 0, 255);
        out[k + 1] = clamp(128 + (at(i, j + 1) - at(i, j - 1)) * 190, 0, 255);
        out[k + 2] = ((at(i, j) - lo) / (hi - lo)) * 255;
        out[k + 3] = 255;
      }
    }
    return out;
  }

  function groundMesh() {
    const step = 25;
    const xs = [-26000, -9000, -2500];
    const ys = [-26000, -9000, -2500];
    for (let x = AREA.x; x <= AREA.x + AREA.w; x += step) xs.push(x);
    for (let y = AREA.y; y <= AREA.y + AREA.h; y += step) ys.push(y);
    xs.push(12500, 19000, 36000);
    ys.push(9000, 16000, 32000);
    const v = new Float32Array(xs.length * ys.length * 3);
    let o = 0;
    ys.forEach((y) => xs.forEach((x) => {
      const cx = clamp(x, AREA.x, AREA.x + AREA.w);
      const cy = clamp(y, AREA.y, AREA.y + AREA.h);
      const d = H.shoreDistance(cx, cy);
      v[o++] = x; v[o++] = y; v[o++] = d < -26 ? H.ground(cx, cy) : Math.min(H.bed(cx, cy), 4);
    }));
    const index = new Uint32Array((xs.length - 1) * (ys.length - 1) * 6);
    o = 0;
    for (let j = 0; j < ys.length - 1; j++) {
      for (let i = 0; i < xs.length - 1; i++) {
        const k = j * xs.length + i;
        index.set([k, k + 1, k + xs.length, k + 1, k + xs.length + 1, k + xs.length], o);
        o += 6;
      }
    }
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, count: index.length };
  }

  function shadowMap(size) {
    if (S.shadow) gl.deleteTexture(S.shadow);
    S.shadow = texture(4, gl.CLAMP_TO_EDGE);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, size, size);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    S.shadowSize = size;
    S.shadowBuffer = S.shadowBuffer || gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, S.shadowBuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, S.shadow, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  function build() {
    compile('ground', GROUND_V, GROUND_F);
    compile('solid', SOLID_V, SOLID_F);
    compile('depth', DEPTH_V, DEPTH_F);
    compile('wake', WAKE_V, WAKE_F);
    compile('glow', GLOW_V, GLOW_F);
    compile('ray', RAY_V, RAY_F);
    compile('rain', SKY_V, RAIN_F);

    const world = HL.models.surroundings();
    S.world = solid(world);
    S.lamps = world.lamps;
    S.fleet = new Map(PORT.calls.map((c) => [c.id, solid(HL.models.vessel(c))]));
    S.tug = solid(HL.models.smallCraft('tug'));
    S.pilot = solid(HL.models.smallCraft('pilot'));
    const part = (c) => ({ ...c, frame: solid(c.frame), boom: solid(c.boom), trolley: solid(c.trolley), load: solid(c.load) });
    S.cranes = { E: part(HL.models.crane(1, HL.models.colours.blue)), S: part(HL.models.crane(0.62, [47, 122, 104])) };
    S.ground = groundMesh();
    S.wake = stream([3, 4]);
    S.glow = stream([4, 3]);
    S.ray = stream([3, 4]);
    S.screen = stream([2]);

    texture(0, gl.CLAMP_TO_EDGE);
    const heights = new Float32Array(grid.nx * grid.ny * 2);
    for (let j = 0, k = 0; j < grid.ny; j++) for (let i = 0; i < grid.nx; i++, k += 2) { heights[k] = grid.field[k / 2]; heights[k + 1] = H.ground(i * grid.cell - grid.pad, j * grid.cell - grid.pad); }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, grid.nx, grid.ny, 0, gl.RG, gl.FLOAT, heights);
    const max = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    const small = Math.min(window.innerWidth, window.innerHeight) < 600;
    texture(1, gl.CLAMP_TO_EDGE, gl.LINEAR_MIPMAP_LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet(Math.min(max, small ? 2048 : 4096), paintSheet));
    gl.generateMipmap(gl.TEXTURE_2D);
    texture(2, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet(1440, (g) => glowSheet(g, world.lamps, world.footprints)));
    texture(3, gl.REPEAT, gl.LINEAR_MIPMAP_LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, waveTile(256));
    gl.generateMipmap(gl.TEXTURE_2D);
    S.shadow = null;
    S.shadowBuffer = null;
    shadowMap(quality > 2 ? 2048 : 1024);
    gl.enable(gl.DEPTH_TEST);
  }

  function start(canvas) {
    gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    if (!gl) return false;
    try {
      build();
    } catch (error) {
      console.warn('The raised view is not available here, using the flat chart.', error);
      return false;
    }
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); scene.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => { build(); scene.lost = false; });
    return true;
  }

  /* ---------- one frame ---------- */
  const lightMatrix = new Float32Array(16);
  function aimLight(dir, cam) {
    // A square of the harbour, seen from the sun.
    const view = Math.max(cam.width, cam.height) / cam.scale;
    const reach = clamp(view * lerp(0.62, 1.05, Math.sin(cam.pitch)), 260, 5200);
    const push = reach * 0.35 * Math.sin(cam.pitch);
    const cx = cam.x + cam.forward[0] * push;
    const cy = cam.y + cam.forward[1] * push;
    const f = dir.map((v) => -v);
    const flat = Math.hypot(f[0], f[1]) || 1;
    const r = [-f[1] / flat, f[0] / flat, 0];
    const u = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]];
    const texel = (2 * reach) / S.shadowSize;
    const snap = (v) => Math.round(v / texel) * texel;
    const [ox, oy, oz] = [snap(r[0] * cx + r[1] * cy), snap(u[0] * cx + u[1] * cy), f[0] * cx + f[1] * cy];
    const depth = reach * 1.6 + 900;
    for (let i = 0; i < 3; i++) {
      lightMatrix[i * 4] = r[i] / reach;
      lightMatrix[i * 4 + 1] = u[i] / reach;
      lightMatrix[i * 4 + 2] = f[i] / depth;
      lightMatrix[i * 4 + 3] = 0;
    }
    lightMatrix[12] = -ox / reach;
    lightMatrix[13] = -oy / reach;
    lightMatrix[14] = -oz / depth;
    lightMatrix[15] = 1;
    return texel;
  }

  const place = (x, y, z, turn, scale = 1) => {
    const c = Math.cos(turn) * scale;
    const s = Math.sin(turn) * scale;
    return [c, s, 0, 0, -s, c, 0, 0, 0, 0, scale, 0, x, y, z, 1];
  };
  const IDENTITY = place(0, 0, 0, 0);
  // Turn about the local x axis first, then place: for crane booms.
  const tilted = (x, y, z, turn, tilt, up) => {
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    const a = Math.cos(tilt);
    const b = Math.sin(tilt);
    return [c, s, 0, 0, -s * a, c * a, b, 0, s * b, -c * b, a, 0, x, y, z + up, 1];
  };

  // Everything solid that moves this frame, as [model, matrix, cargo].
  function movers(frame) {
    const list = [];
    frame.vessels.forEach((v) => {
      const cargo = [v.cargo.progress, v.cargo.returns ? 1 : 0, 1];
      list.push([S.fleet.get(v.id), place(v.x, v.y, v.z, v.heading), cargo]);
    });
    frame.craft.forEach((t) => list.push([t.kind === 'tug' ? S.tug : S.pilot, place(t.x, t.y, PORT.tide(frame.time) - 1.8, t.heading), null]));
    frame.cranes.forEach((c) => {
      const kit = S.cranes[c.kind];
      const turn = Math.atan2(c.out[1], c.out[0]) - Math.PI / 2;
      const base = H.LAND + 0.2;
      list.push([kit.frame, place(c.x, c.y, base, turn), null]);
      list.push([kit.boom, tilted(c.x, c.y, base, turn, c.lift * 1.32, kit.height), null]);
      const at = lerp(-20, kit.reach * 0.9, c.trolley);
      const tx = c.x + c.out[0] * at;
      const ty = c.y + c.out[1] * at;
      if (c.lift < 0.05 || at < 0) {
        list.push([kit.trolley, place(tx, ty, base + kit.height, turn), null]);
        if (c.busy) list.push([kit.load, place(tx, ty, base + c.hook * kit.height * 0.86 + 5, turn), null, c.hook]);
      } else list.push([kit.trolley, place(c.x - c.out[0] * 24, c.y - c.out[1] * 24, base + kit.height, turn), null]);
    });
    return list;
  }

  function useful(p, frame, sky, air) {
    const { u } = p;
    const cam = HL.camera;
    gl.useProgram(p.program);
    const set3 = (name, v) => { if (u[name]) gl.uniform3fv(u[name], v); };
    const set1 = (name, v) => { if (u[name]) gl.uniform1f(u[name], v); };
    if (u.uView) gl.uniformMatrix4fv(u.uView, false, cam.matrix);
    if (u.uLight) gl.uniformMatrix4fv(u.uLight, false, lightMatrix);
    set3('uEye', cam.eye); set3('uSun', sky.dir); set3('uSunCol', sky.sun); set3('uAmb', sky.ambient); set3('uSky', sky.sky); set3('uHorizon', sky.horizon);
    set1('uNight', sky.night); set1('uTide', PORT.tide(frame.time)); set1('uSeconds', frame.seconds);
    set1('uFog', air.fog); set1('uRain', air.rain); set1('uShadowOn', quality > 0 ? 1 : 0); set1('uTexel', frame.texel);
    set1('uDetail', clamp(cam.scale * 2.4 - 0.15, 0, 1));
    if (u.uHaze) gl.uniform2f(u.uHaze, cam.distance * 1.55 + 900, cam.distance * 4.6 + 6500);
    if (u.uArea) gl.uniform4f(u.uArea, AREA.x, AREA.y, AREA.w, AREA.h);
    [['uBed', 0], ['uPaint', 1], ['uGlow', 2], ['uWaves', 3], ['uShadow', 4]].forEach(([name, unit]) => { if (u[name]) gl.uniform1i(u[name], unit); });
    return u;
  }

  function wakes(frame) {
    const data = [];
    frame.vessels.concat(frame.craft).forEach((v) => {
      if (!v.trail || v.trail.length < 2) return;
      const rows = v.trail.map((p) => {
        const nx = -Math.sin(p.heading);
        const ny = Math.cos(p.heading);
        const half = v.beam * 0.42 + p.back * 0.2;
        return [[p.x + nx * half, p.y + ny * half, 0, 1, p.back, half, p.k], [p.x - nx * half, p.y - ny * half, 0, -1, p.back, half, p.k], [p.x, p.y, 0, 0, p.back, half, p.k]];
      });
      for (let i = 0; i < rows.length - 1; i++) {
        const [a, b] = [rows[i], rows[i + 1]];
        [[0, 2], [2, 1]].forEach(([l, r]) => data.push(...a[l], ...b[l], ...a[r], ...a[r], ...b[l], ...b[r]));
      }
    });
    return data;
  }

  const TINT = { w: [1, 0.96, 0.86], r: [1, 0.16, 0.12], g: [0.1, 1, 0.5], y: [1, 0.8, 0.2] };
  function glows(frame, sky) {
    const data = [];
    const add = (x, y, z, k, tint, level = 1) => data.push(x, y, z, k, tint[0] * level, tint[1] * level, tint[2] * level);
    const { night } = sky;
    if (night > 0.02) {
      S.lamps.forEach(([x, y, z, k]) => add(x, y, z, k * 0.62, [1, 0.74, 0.42], night * 0.85));
      const tide = PORT.tide(frame.time);
      const steady = HL.desk.reduced;
      H.marks.forEach((m) => { if (steady || H.shining(m.light, frame.seconds + m.x * 0.01)) add(m.x, m.y, tide + 6, 1.15, TINT[m.light.colour], night); });
      H.lights.forEach((l) => { if (steady || l.period === 1 || H.shining(l, frame.seconds)) add(l.x, l.y, l.z + 1, l.kind === 'house' ? 3.2 : 1.35, TINT[l.colour], night); });
      frame.vessels.forEach((v) => {
        const c = Math.cos(v.heading);
        const s = Math.sin(v.heading);
        const at = (u, w) => [v.x + u * c - w * s, v.y + u * s + w * c];
        const deck = v.z + HL.models.deckHeight(v);
        const L = v.length;
        if (v.state === 'alongside') {
          [-0.42, -0.2, 0.02, 0.24, 0.42].forEach((k, i) => add(...at(L * k, (i % 2 ? 1 : -1) * v.beam * 0.2), deck + 16, 0.55, TINT.w, night * 0.75));
        } else if (v.state === 'anchored' || v.state === 'anchoring') {
          add(...at(L * 0.44, 0), deck + 12, 0.9, TINT.w, night);
          add(...at(-L * 0.44, 0), deck + 6, 0.8, TINT.w, night);
          [-0.25, 0, 0.22].forEach((k) => add(...at(L * k, 0), deck + 6, 0.4, [1, 0.8, 0.5], night * 0.7));
        } else {
          add(...at(L * 0.36, 0), deck + 22, 0.95, TINT.w, night);
          add(...at(-L * 0.24, 0), deck + 34, 0.95, TINT.w, night);
          add(...at(-L * 0.2, -v.beam * 0.5), deck + 20, 0.95, TINT.r, night);
          add(...at(-L * 0.2, v.beam * 0.5), deck + 20, 0.95, TINT.g, night);
          add(...at(-L * 0.49, 0), deck + 4, 0.7, TINT.w, night);
        }
      });
      frame.craft.forEach((t) => { add(t.x, t.y, tide + 14, 0.5, TINT.w, night); add(t.x, t.y, tide + 10, 0.42, t.kind === 'tug' ? TINT.y : TINT.r, night * 0.8); });
      frame.cranes.forEach((c) => { add(c.x - c.out[0] * 9, c.y - c.out[1] * 9, H.LAND + (c.kind === 'E' ? 75 : 47), 0.42, TINT.r, night * 0.9); });
    }
    return data;
  }

  // Beams: the lighthouse sweeping round, and the sector light up the channel.
  function rays(frame, sky, air) {
    const data = [];
    const k = sky.night * (1 + air.fog * 0.8);
    if (k < 0.03) return data;
    const fan = (x, y, z, angle, spread, reach, tint, strength, soft = true) => {
      const steps = 6;
      const rings = [0, 0.05, 0.2, 0.55, 1];
      const at = (i, r) => {
        const a = angle + (i / steps - 0.5) * spread;
        const side = soft ? 1 - Math.abs(i / steps - 0.5) * 2 : 1;
        return [x + Math.cos(a) * reach * r, y + Math.sin(a) * reach * r, lerp(z, 14, Math.min(1, r * 1.6)), ...tint, strength * k * side * (1 - r) ** 1.6];
      };
      for (let i = 0; i < steps; i++) for (let q = 0; q < rings.length - 1; q++) data.push(...at(i, rings[q]), ...at(i, rings[q + 1]), ...at(i + 1, rings[q]), ...at(i + 1, rings[q]), ...at(i, rings[q + 1]), ...at(i + 1, rings[q + 1]));
    };
    const house = H.lights[0];
    const turn = HL.desk.reduced ? 1.1 : (frame.seconds / house.period) * Math.PI * 2;
    [0, 1, 2].forEach((i) => fan(house.x, house.y, house.z, turn - (i * 2.2 * Math.PI * 2) / house.period, 0.11, 3400, [1, 0.94, 0.78], 0.42));
    const lead = H.lights.find((l) => l.kind === 'lead');
    const west = Math.PI + 0.012;
    fan(lead.x, lead.y, lead.z, west, 0.034, 6400, [1, 0.95, 0.82], 0.2, false);
    fan(lead.x, lead.y, lead.z, west + 0.052, 0.07, 5200, [1, 0.2, 0.16], 0.15, false);
    fan(lead.x, lead.y, lead.z, west - 0.052, 0.07, 5200, [0.12, 0.95, 0.5], 0.13, false);
    return data;
  }

  function draw(frame) {
    if (scene.lost) return;
    const cam = HL.camera;
    const sky = light(frame.time);
    const wx = weather(frame.time);
    frame.texel = aimLight(sky.dir, cam);
    const list = movers(frame);

    if (quality > 0) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, S.shadowBuffer);
      gl.viewport(0, 0, S.shadowSize, S.shadowSize);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      const { program, u } = programs.depth;
      gl.useProgram(program);
      gl.uniformMatrix4fv(u.uLight, false, lightMatrix);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(1.5, 2);
      [[S.world, IDENTITY, null], ...list].forEach(([model, matrix, cargo]) => {
        gl.uniformMatrix4fv(u.uModel, false, matrix);
        gl.uniform3fv(u.uCargo, cargo || [0, 0, 0]);
        gl.bindVertexArray(model.vao);
        gl.drawArrays(gl.TRIANGLES, 0, model.count);
      });
      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.clearColor(...sky.horizon.map((v, i) => lerp(v, sky.sky[i], 0.35)), 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    let u = useful(programs.solid, frame, sky, wx);
    [[S.world, IDENTITY, null], ...list].forEach(([model, matrix, cargo]) => {
      gl.uniformMatrix4fv(u.uModel, false, matrix);
      gl.uniform3fv(u.uCargo, cargo || [0, 0, 0]);
      gl.bindVertexArray(model.vao);
      gl.drawArrays(gl.TRIANGLES, 0, model.count);
    });

    u = useful(programs.ground, frame, sky, wx);
    gl.uniform1f(u.uInk, frame.ink);
    gl.uniform1f(u.uReveal, frame.reveal);
    gl.uniform2f(u.uCentre, 5900, 2900);
    const away = Math.sin(cam.pitch);
    gl.uniform2f(u.uAway, cam.forward[0] * away, cam.forward[1] * away);
    gl.bindVertexArray(S.ground.vao);
    gl.drawElements(gl.TRIANGLES, S.ground.count, gl.UNSIGNED_INT, 0);

    gl.enable(gl.BLEND);
    gl.depthMask(false);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const trail = wakes(frame);
    if (trail.length) { useful(programs.wake, frame, sky, wx); fill(S.wake, trail, gl.TRIANGLES); }
    gl.blendFunc(gl.ONE, gl.ONE);
    const beams = rays(frame, sky, wx);
    if (beams.length) { useful(programs.ray, frame, sky, wx); fill(S.ray, beams, gl.TRIANGLES); }
    const points = glows(frame, sky);
    if (points.length) {
      u = useful(programs.glow, frame, sky, wx);
      gl.uniform1f(u.uPixels, cam.scale * cam.distance * (gl.drawingBufferHeight / cam.height));
      fill(S.glow, points, gl.POINTS);
    }
    if (wx.rain > 0.01 && !HL.desk.reduced) {
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      u = useful(programs.rain, frame, sky, wx);
      gl.uniform2f(u.uSize, cam.width, cam.height);
      gl.disable(gl.DEPTH_TEST);
      fill(S.screen, [-1, -1, 3, -1, -1, 3], gl.TRIANGLES);
      gl.enable(gl.DEPTH_TEST);
    }
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  const scene = {
    start, draw, light, weather, WEATHER, lost: false,
    get quality() { return quality; },
    set quality(q) { quality = clamp(q, 0, 3); if (gl) shadowMap(quality > 2 ? 2048 : 1024); },
  };
  HL.scene = scene;
  void toShape;
})();
