// Mezzi del mappamondo disegnati dalla scheda grafica: migliaia di punti in movimento senza affaticare il processore.
// Se non è disponibile restituisce null e globe.js li disegna nel modo classico.
const HEAD = '#version 300 es\nprecision highp float;\n';
// P e U: posizione di partenza e direzione sulla sfera. M: velocità angolare, angolo massimo, ora del segnale.
const MOVE = `layout(location=0) in vec3 P; layout(location=1) in vec3 U; layout(location=2) in vec3 M;
uniform vec3 X, Y, Z; uniform vec2 S; uniform float T, N, old;
bool gone(float g) { return g > M.y || N - M.z > old; } vec3 see(vec3 q) { return vec3(dot(X, q), dot(Y, q), dot(Z, q)); }\n`;
const SHIP = [MOVE + `uniform float size; out vec2 dir;
void main() { float g = M.x * max(0., T - M.z), c = cos(g), s = sin(g); vec3 q = see(P * c + U * s); vec2 d = see(U * c - P * s).xy; float l = length(d); dir = l > .01 ? d / l : vec2(0., 1.);
  gl_Position = q.z < 0. || gone(g) ? vec4(2., 2., 2., 1.) : vec4(q.xy * S, 0., 1.); gl_PointSize = size; }`,
`in vec2 dir; uniform float size, unit; uniform vec4 ink, edge; out vec4 o;
void main() { vec2 p = (gl_PointCoord - .5) * vec2(size, -size); float d;
  if (unit == 0.) { o = ink * smoothstep(.5, -.5, length(p) - size * .5 + 1.); return; }
  float a = dot(p, dir) / unit, b = abs(dot(p, vec2(-dir.y, dir.x))) / unit; d = max((a - 1.7 + b * 2.7) / 2.88, (-.4 - .6 * b - a) / 1.166) * unit;
  float i = smoothstep(.5, -.5, d); o = mix(edge * smoothstep(1.7, .7, d), ink, i); }`];
const TAIL = [MOVE + `uniform float back, wide; uniform vec2 px; out float f;
void main() { float g = M.x * max(0., T - M.z), h = g - M.x * back; vec3 a = see(P * cos(g) + U * sin(g)), b = see(P * cos(h) + U * sin(h)); vec2 A = a.xy * S / px, B = b.xy * S / px, d = A - B; float l = length(d); f = gl_VertexID < 2 ? 1. : 0.;
  if (a.z < 0. || b.z < 0. || gone(g) || l < .2) { gl_Position = vec4(2., 2., 2., 1.); return; }
  gl_Position = vec4(((gl_VertexID < 2 ? A : B) + vec2(-d.y, d.x) / l * (gl_VertexID % 2 == 0 ? wide : -wide)) * px, 0., 1.); }`,
`in float f; uniform vec4 ink; out vec4 o; void main() { o = ink * f; }`];
// Treni, traghetti e pullman: la posizione è già in punti dello schermo. K: 1 cerchio, 2 rombo, 3 quadrato, 9 anello della scelta; negativo = solo orario previsto.
const DOTS = [`layout(location=0) in vec3 A; uniform vec2 px; uniform float size, ring; flat out float k; out float s;
void main() { k = A.z; s = k == 9. ? ring : size; gl_Position = vec4(A.x * px.x - 1., 1. - A.y * px.y, 0., 1.); gl_PointSize = s; }`,
`flat in float k; in float s; uniform vec4 c1, c2, c3, sea, ink; uniform float far, veil, dpr; out vec4 o;
void main() { vec2 p = (gl_PointCoord - .5) * s; float t = abs(k), r = s * .5 - 1.;
  if (k == 9.) { o = ink * smoothstep(dpr + .5, dpr - .5, abs(length(p) - r + dpr)); return; }
  vec4 c = t == 1. ? c1 : t == 2. ? c2 : c3; if (far == 1.) { o = c * (k < 0. ? .6 : 1.) * veil; return; }
  float d = t == 1. ? length(p) - r * .72 : t == 2. ? (abs(p.x) + abs(p.y) - r) * .707 : max(abs(p.x), abs(p.y)) - r * .72, i = smoothstep(.5, -.5, d);
  o = (k < 0. ? mix(c, sea, smoothstep(.5, -.5, d + 1.3 * dpr)) : c) * i * veil; }`];

export function gpu(cv, css) {
  let gl; try { gl = cv.getContext('webgl2', { alpha: true, antialias: false, depth: false, premultipliedAlpha: true, powerPreference: 'low-power' }); } catch {} if (!gl) return null;
  const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), col = {};
  const rgba = (c, a = 1) => { const v = col[c] ??= (pen.clearRect(0, 0, 1, 1), pen.fillStyle = c, pen.fillRect(0, 0, 1, 1), [...pen.getImageData(0, 0, 1, 1).data].map(x => x / 255)); return [v[0] * a, v[1] * a, v[2] * a, a]; };
  const build = ([v, f]) => {
    const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const x = gl.createShader(t); gl.shaderSource(x, HEAD + s); gl.compileShader(x); gl.attachShader(p, x); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p) || 'webgl');
    const u = {}; for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); } return { p, u };
  };
  let ship, tail, dots, fleet, spare; const ready = () => { ship = build(SHIP); tail = build(TAIL); dots = build(DOTS); fleet = {}; spare = gl.createBuffer(); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); };
  try { ready(); } catch (e) { console.warn(e); return null; }
  const me = { on: true, draw, end() { me.on = false; gl.getExtension('WEBGL_lose_context')?.loseContext(); } };
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); me.on = false; }); let over = false;
  cv.addEventListener('webglcontextrestored', () => { if (!over) try { ready(); me.on = true; } catch { over = true; } });
  // Carica nella scheda grafica le posizioni nuove, solo quando cambiano.
  function load(k, F) {
    const o = fleet[k] ??= { b: gl.createBuffer() }; gl.bindBuffer(gl.ARRAY_BUFFER, o.b); if (o.F === F && o.key === F.key) return o; const n = F.n, a = new Float32Array(n * 9); o.F = F; o.key = F.key; o.t0 = Date.now();
    for (let i = 0; i < n; i++) { for (let j = 0; j < 6; j++) a[i * 9 + j] = F.V[i * 6 + j]; a[i * 9 + 6] = F.w[i]; a[i * 9 + 7] = F.lim[i]; a[i * 9 + 8] = (F.t[i] - o.t0) / 1000; }
    gl.bufferData(gl.ARRAY_BUFFER, a, gl.DYNAMIC_DRAW); return o;
  }
  const attr = div => { for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 36, i * 12); gl.vertexAttribDivisor(i, div); } };
  // v: { W, H, R, dpr, E, t, real, veil, far, back } · L: [{ k, F, c, size, old }] · D: treni · sel: punto scelto
  function draw(v, L, D, n, look) {
    if (!me.on) return; const d = v.dpr, w = Math.round(v.W * d), h = Math.round(v.H * d); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); const px = [2 / v.W, 2 / v.H];
    const points = n => { const { p, u } = dots; gl.useProgram(p); gl.vertexAttribDivisor(0, 0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0); gl.disableVertexAttribArray(1); gl.disableVertexAttribArray(2); gl.enableVertexAttribArray(0); gl.uniform2fv(u.px, px); gl.uniform1f(u.size, look.dot * (v.far ? 2 : 3) * d + (v.far ? 0 : 2)); gl.uniform1f(u.ring, (look.ring * 2 + 2) * d + 2); gl.uniform1f(u.far, v.far ? 1 : 0); gl.uniform1f(u.veil, v.veil); gl.uniform1f(u.dpr, d); for (const k of ['c1', 'c2', 'c3', 'sea', 'ink']) gl.uniform4fv(u[k], rgba(look[k])); gl.drawArrays(gl.POINTS, 0, n); };
    if (n) { gl.bindBuffer(gl.ARRAY_BUFFER, spare); gl.bufferData(gl.ARRAY_BUFFER, D.subarray(0, n * 3), gl.STREAM_DRAW); points(n); }
    for (const l of L) {
      const o = load(l.k, l.F), set = ({ p, u }) => { gl.useProgram(p); gl.uniform3fv(u.X, v.E.subarray(0, 3)); gl.uniform3fv(u.Y, v.E.subarray(3, 6)); gl.uniform3fv(u.Z, v.E.subarray(6, 9)); gl.uniform2f(u.S, v.R * px[0], v.R * px[1]); gl.uniform1f(u.T, (v.t - o.t0) / 1000); gl.uniform1f(u.N, (v.real - o.t0) / 1000); gl.uniform1f(u.old, l.old); return u; };
      if (v.back > 0) { const u = set(tail); attr(1); gl.uniform1f(u.back, v.back); gl.uniform1f(u.wide, v.far ? .5 : .8); gl.uniform2fv(u.px, px); gl.uniform4fv(u.ink, rgba(l.c, .6 * v.veil)); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, l.F.n); }
      const u = set(ship); attr(0); gl.uniform1f(u.unit, v.far ? 0 : l.size * d); gl.uniform1f(u.size, v.far ? 2 * d + 2 : l.size * d * 3.4 + 4); gl.uniform4fv(u.ink, rgba(l.c, v.veil)); gl.uniform4fv(u.edge, rgba(look.sea, v.veil)); gl.drawArrays(gl.POINTS, 0, l.F.n);
    }
    if (look.at) { gl.bindBuffer(gl.ARRAY_BUFFER, spare); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([look.at[0], look.at[1], 9]), gl.STREAM_DRAW); points(1); }
  }
  return me;
}
