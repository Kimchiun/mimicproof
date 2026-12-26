// Draws the fruit in the example shop: no photos and nothing to license, only math. Usage: node site/tools/fruit.ts <new folder> [rays for each pixel] [names]
// Afterwards, to put the pictures into the shop: node site/tools/fruit.ts <that folder> into examples/shop-web/index.html
// Every pixel follows rays of light through shapes described as distances. It needs a graphics card, and takes under a minute with a good one.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const out = process.argv[2]!, into = process.argv[3] === 'into' ? process.argv[4] : undefined, RAYS = Number(into ? 0 : process.argv[3] ?? 320), only = process.argv[4]?.split(',');
if (!out) throw new Error('Name a folder for the pictures');

const COMMON = /* glsl */ `#version 300 es
precision highp float; precision highp int;
uniform sampler2D before; uniform int frame; uniform vec2 size; uniform vec4 grapes[40];
uniform vec3 eye, aim; uniform float zoom;
out vec4 color;
uint seed;
float rnd() { seed = seed * 747796405u + 2891336453u; uint w = ((seed >> ((seed >> 28u) + 4u)) ^ seed) * 277803737u; return float((w >> 22u) ^ w) / 4294967295.; }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float hash(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float noise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
float fbm(vec3 p) { return noise(p) * .5 + noise(p * 2.03) * .25 + noise(p * 4.1) * .13 + noise(p * 8.2) * .07; }
/* How far the nearest of many scattered dots is */
float dots(vec3 p) { vec3 i = floor(p), f = fract(p); float d = 9.; for (int x = -1; x < 2; x++) for (int y = -1; y < 2; y++) for (int z = -1; z < 2; z++) { vec3 g = vec3(x, y, z), o = vec3(hash(i + g), hash(i + g + 7.7), hash(i + g + 3.3)); d = min(d, length(g + o - f)); } return d; }
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
float stick(vec3 p, vec3 a, vec3 b, float r, float s) { vec3 q = p - a, d = b - a; float t = clamp(dot(q, d) / dot(d, d), 0., 1.); return length(q - d * t) - mix(r, s, t); }

struct Hit { float d; int m; vec3 p; }; // distance, material, place on the fruit
void put(inout Hit h, float d, int m, vec3 p) { if (d < h.d) h = Hit(d, m, p); }
const int FLOOR = 0, APPLE = 1, STEM = 2, BANANA = 3, GRAPE = 4, TWIG = 5, ORANGE = 6, LEMON = 7, AVOCADO = 8, PIT = 9, LEAF = 10;

void apple(inout Hit h, vec3 p) {
  float near = length(p) - 1.5; if (near > .5) { h.d = min(h.d, near); return; }
  vec3 q = p; q.xz *= 1. + .13 * smoothstep(.5, -1., p.y); q.x *= 1.02;
  float a = atan(q.z, q.x), r = sqrt(dot(q.xz, q.xz) + .004);
  r *= 1. - .035 * cos(5. * a) * smoothstep(.1, -.8, q.y) - .02 * cos(3. * a + 1.) * smoothstep(0., .8, q.y);
  put(h, (length(vec2(r - .36, q.y * .84)) - .62) * .82, APPLE, p);
  put(h, min(stick(p, vec3(0, .42, 0), vec3(.05, .76, .02), .03, .028), stick(p, vec3(.05, .76, .02), vec3(.15, 1.0, .05), .028, .045)) * .9, STEM, p);
}
/* One arched banana. The crown is at x = -1.2 */
float one(vec3 p, out float s) {
  const float R = 1.35, A = .98; vec2 c = p.xy - vec2(0, -R); float t = atan(c.x, c.y), k = clamp(t, -A, A); s = k / A;
  vec3 v = p - vec3(R * sin(k), -R + R * cos(k), 0); vec2 u = vec2(dot(v.xy, vec2(sin(k), cos(k))), v.z);
  float body = .275 * sqrt(max(0., 1. - pow(abs(s * .97 + .02), 5.))), w = mix(.085, body, smoothstep(-.98, -.62, s)); w = mix(w, .06, smoothstep(.86, 1., s));
  return (length(v) - w * (1. + .045 * cos(5. * atan(u.y, u.x) + .5))) * .72;
}
void bananas(inout Hit h, vec3 p) {
  float near = length(p - vec3(.1, .1, 0)) - 1.75; if (near > .5) { h.d = min(h.d, near); return; }
  for (int i = 0; i < 4; i++) { vec3 q = p; float n = float(i) - 1.5; q.x += 1.12; q.xz = rot(n * .29) * q.xz; q.x -= 1.12; q.z -= n * .1; q.yz = rot(-n * .24) * q.yz; q.y -= .55 - .02 * n * n; float s, d = one(q, s); put(h, d, BANANA, vec3(s, atan(q.z, q.y + .3), float(i))); }
  h.d = min(h.d, 9.); float crown = (length((p - vec3(-1.17, .0, 0)) * vec3(1.1, .8, .62)) - .15) * .8; if (crown < h.d + .12) { float d = smin(crown, h.d, .12); if (crown < h.d) h.m = BANANA, h.p = vec3(mix(-.975, -1.03, smoothstep(-1.22, -1.29, p.x)), p.y, 9); h.d = d; }
}
void bunch(inout Hit h, vec3 p) {
  float near = length(p) - 1.75; if (near > .5) { h.d = min(h.d, near); return; }
  for (int i = 0; i < 40; i++) { vec3 q = p - grapes[i].xyz; put(h, length(q * vec3(1, .94, 1)) - grapes[i].w, GRAPE, q + float(i) * 5.); }
  put(h, min(stick(p, vec3(-.5, .55, .05), vec3(-1.14, .86, .1), .035, .042), stick(p, vec3(-1.14, .86, .1), vec3(-1.25, .92, -.14), .042, .055)), TWIG, p);
}
/* A round fruit. A half one shows its inside: +y is the cut side */
void round_(inout Hit h, vec3 p, int m, bool cut) {
  float near = length(p) - 1.3; if (near > .5) { h.d = min(h.d, near); return; }
  float d; vec3 q = p;
  if (m == ORANGE) d = length(p * vec3(1, 1.03, 1)) - .9 - .0;
  else { float a = length(p.xz) ; d = (length(vec2(a, p.y * .8)) - .72); d = smin(d, length(p - vec3(0, .92, 0)) - .1, .32); d = smin(d, length(p + vec3(0, .9, 0)) - .08, .3); d *= .85; }
  if (cut) d = max(d, m == ORANGE ? p.y : p.y);
  put(h, d, m, cut ? q + vec3(0, 50, 0) : q);
}
void avocado(inout Hit h, vec3 p, bool cut) {
  float near = length(p) - 1.4; if (near > .5) { h.d = min(h.d, near); return; }
  float d = smin(length(p - vec3(-.22, 0, 0)) - .66, length(p - vec3(.55, 0, 0)) - .37, .75);
  float whole = d; if (cut) { d = max(d, p.y); d = max(d, -(length(p - vec3(-.24, .02, 0)) - .335)); put(h, length(p - vec3(-.24, .02, 0)) - .325, PIT, p); }
  put(h, d * .9, AVOCADO, cut ? vec3(whole, p.y + 50., p.z) : p);
}
Hit scene(vec3 p);
Hit map(vec3 p) { Hit h = scene(p); put(h, p.y, FLOOR, p); return h; }
float bump(Hit h) {
  if (h.m == ORANGE && h.p.y < 40.) return .007 * smoothstep(.45, .1, dots(h.p * 19.)); if (h.m == LEMON && h.p.y < 40.) return .008 * smoothstep(.5, .1, dots(h.p * 14.)) + .025 * noise(h.p * 5.);
  if (h.m == ORANGE || h.m == LEMON) return h.p.y > 49.995 ? .006 * noise(vec3(h.p.xz * 34., 0)) : .007 * smoothstep(.45, .1, dots(h.p * 19.));
  if (h.m == AVOCADO && h.p.y < 40.) return .035 * fbm(h.p * 13.); if (h.m == STEM || h.m == TWIG) return .012 * noise(h.p * 30.); if (h.m == PIT) return .012 * fbm(h.p * 6.); if (h.m == BANANA) return .004 * noise(vec3(h.p.x * 9., h.p.y * 3., h.p.z)); return 0.;
}
vec3 normal(vec3 p, float e) { vec2 k = vec2(1, -1); vec3 n = vec3(0); Hit h; h = map(p + k.xyy * e); n += k.xyy * (h.d + bump(h)); h = map(p + k.yyx * e); n += k.yyx * (h.d + bump(h)); h = map(p + k.yxy * e); n += k.yxy * (h.d + bump(h)); h = map(p + k.xxx * e); n += k.xxx * (h.d + bump(h)); return normalize(n); }

/* Colour, and how rough the skin is */
vec4 skin(Hit h, vec3 n) {
  vec3 p = h.p;
  if (h.m == APPLE) {
    float a = atan(p.z, p.x), streak = noise(vec3(cos(a) * 9., p.y * .9, sin(a) * 9.)) * .6 + noise(vec3(cos(a) * 26., p.y * 1.6, sin(a) * 26.)) * .4, warm = smoothstep(.42, .75, fbm(p * 1.1 + 4.) + .22 * (streak - .5) + .1 * p.x);
    vec3 c = mix(vec3(.50, .012, .018), vec3(.70, .055, .03), streak); c = mix(c, vec3(.82, .42, .08), warm * .75 * smoothstep(.2, .8, streak + .25));
    float r = length(p.xz); c = mix(c, vec3(.55, .48, .10), smoothstep(.34, .06, r) * step(0., p.y) * .85);
    c = mix(c, vec3(.88, .62, .34), smoothstep(.13, .07, dots(p * 7.)) * .5); return vec4(c, .09);
  }
  if (h.m == STEM) return vec4(vec3(.17, .09, .04) * (.6 + noise(p * 20.)), .7);
  if (h.m == TWIG) return vec4(mix(vec3(.22, .16, .05), vec3(.30, .32, .08), noise(p * 6.)), .6);
  if (h.m == BANANA) {
    float s = p.x; vec3 c = mix(vec3(.86, .53, .035), vec3(.90, .62, .06), noise(vec3(s * 4., p.y * 2., p.z * 9.))); c = mix(c, vec3(.52, .55, .08), smoothstep(-.6, -.95, s) * .75);
    c = mix(c, vec3(.16, .09, .04), smoothstep(.945, .985, s)); c = mix(c, vec3(.23, .15, .06), smoothstep(-.995, -1.01, s) * .8);
    float f = dots(vec3(s * 11., p.y * 4.5, p.z * 7.)); c = mix(c, vec3(.34, .17, .05), smoothstep(.15, .06, f) * .6 * step(.45, noise(vec3(s * 5., p.y * 3., p.z * 3.)))); return vec4(c, .32);
  }
  if (h.m == GRAPE) { float dust = smoothstep(.3, .75, fbm(p * 5.)); return vec4(mix(vec3(.065, .006, .03), vec3(.17, .12, .22), dust * .5), mix(.06, .42, dust)); }
  if (h.m == ORANGE || h.m == LEMON) {
    bool o = h.m == ORANGE; vec3 rind = o ? mix(vec3(.88, .24, .008), vec3(.92, .33, .015), noise(p * 2.)) : mix(vec3(.90, .62, .03), vec3(.88, .68, .06), noise(p * 2.));
    if (p.y > 49.995) {
      float r = length(p.xz) / (o ? .9 : .735), a = atan(p.z, p.x) / 6.28318 * (o ? 11. : 9.), k = abs(fract(a) - .5) * 2., line = (1. - k) * r;
      vec3 pith = vec3(.90, .80, .56), pulp = o ? mix(vec3(.90, .27, .015), vec3(.96, .46, .05), noise(vec3(floor(a) * 9., r * 5., k * 9.))) : mix(vec3(.90, .72, .20), vec3(.95, .85, .40), noise(vec3(floor(a) * 9., r * 5., k * 9.)));
      vec3 c = mix(pith, pulp, smoothstep(.02, .06, line) * smoothstep(.06, .1, r) * smoothstep(.90, .87, r)); return vec4(mix(c, rind, smoothstep(.955, .975, r)), .16);
    }
    if (p.y > 40.) p.y -= 50.;
    if (o) rind = mix(rind, vec3(.20, .22, .05), smoothstep(.07, .05, length(p.xz)) * step(0., p.y)); return vec4(rind, .3);
  }
  if (h.m == AVOCADO) {
    if (p.y > 49.995) { float e = -p.x; vec3 c = mix(vec3(.28, .42, .05), vec3(.62, .66, .14), smoothstep(.012, .07, e)); c = mix(c, vec3(.86, .80, .36), smoothstep(.06, .26, e)); return vec4(mix(vec3(.04, .06, .015), c, smoothstep(.008, .02, e)), .28); }
    return vec4(mix(vec3(.022, .036, .012), vec3(.055, .078, .02), smoothstep(.3, .8, fbm(p.yxz * 9.))), .4);
  }
  if (h.m == PIT) return vec4(mix(vec3(.22, .085, .03), vec3(.42, .20, .08), fbm(p * vec3(3, 9, 3))), .22);
  return vec4(GROUND, .8);
}

const vec3 KEY = normalize(vec3(-.62, 1.05, .30));
vec3 sky(vec3 d, bool lamp) { vec3 c = mix(vec3(.80, .79, .78), vec3(.95, .97, 1.), smoothstep(0., .9, d.y)); if (lamp) c += vec3(9., 8.6, 8.) * smoothstep(.955, .975, dot(d, KEY)); c += vec3(1.1) * smoothstep(.86, .9, dot(d, normalize(vec3(.95, .55, -.35)))); return c; }
bool march(vec3 o, vec3 d, float far, out vec3 p, out Hit h) { float t = 0.; for (int i = 0; i < 170; i++) { p = o + d * t; h = map(p); if (h.d < .0006) return true; t += h.d; if (t > far) return false; } return h.d < .01; }
vec3 around(vec3 n, float cosmin) { float z = mix(cosmin, 1., rnd()), f = 6.28318 * rnd(), r = sqrt(1. - z * z); vec3 a = normalize(abs(n.y) < .9 ? cross(n, vec3(0, 1, 0)) : cross(n, vec3(1, 0, 0))), b = cross(n, a); return normalize(a * cos(f) * r + b * sin(f) * r + n * z); }
vec3 diffuse(vec3 n) { float f = 6.28318 * rnd(), z = 2. * rnd() - 1., r = sqrt(1. - z * z); return normalize(n * 1.0001 + vec3(cos(f) * r, sin(f) * r, z)); }

vec3 trace(vec3 o, vec3 d) {
  vec3 light = vec3(0), left = vec3(1); bool lamp = true;
  for (int i = 0; i < 6; i++) {
    vec3 p, q; Hit h, g; if (!march(o, d, 40., p, h)) { light += left * min(sky(d, lamp), vec3(i == 0 ? 1. : 12.)); break; }
    vec3 n = normal(p, .0012); vec4 s = skin(h, n); if (dot(n, d) > 0.) n = normalize(n - d * dot(n, d) * 1.02);
    float shine = h.m == FLOOR ? .0 : .035 + .965 * pow(1. - max(0., dot(n, -d)), 5.) * (1. - s.a * .75); o = p + n * .0025;
    if (rnd() < shine) { d = normalize(reflect(d, n) + s.a * s.a * 1.6 * diffuse(n)); if (dot(d, n) <= 0.) d = reflect(d, n); lamp = true; }
    else {
      left *= s.rgb; vec3 l = around(KEY, .965); float c = dot(n, l);
      /* Light goes a little way into fruit, so its shadow side is not hard */
      float soft = h.m == GRAPE ? .35 : h.m == FLOOR ? 0. : .16; float w = max(0., (c + soft) / (1. + soft));
      if (w > 0. && !march(p + n * .004 + (c < 0. ? l * .03 : vec3(0)), l, 12., q, g)) light += left * w * vec3(2.05, 1.96, 1.84); else if (h.m != FLOOR && w > 0.) light += left * left * w * .22 * soft * 6.;
      d = diffuse(n); lamp = false;
    }
    float keep = max(left.r, max(left.g, left.b)); if (i > 2) { if (rnd() > keep) break; left /= keep; }
  }
  return light;
}
void main() {
  seed = uint(gl_FragCoord.x) * 1973u + uint(gl_FragCoord.y) * 9277u + uint(frame) * 26699u + 1u; rnd(); rnd();
  vec2 uv = (gl_FragCoord.xy + vec2(rnd(), rnd()) - size * .5) / size.y; vec3 f = normalize(aim - eye), r = normalize(cross(f, vec3(0, 1, 0))), u = cross(r, f);
  vec3 d = normalize(f * zoom + uv.x * r + uv.y * u); float focus = length(aim - eye); vec2 lens = sqrt(rnd()) * vec2(cos(6.283 * rnd()), sin(6.283 * rnd())) * .035;
  vec3 o = eye + r * lens.x + u * lens.y; d = normalize(eye + d * focus - o);
  vec3 c = trace(o, d); if (any(isnan(c)) || any(isinf(c))) c = vec3(0); color = texelFetch(before, ivec2(gl_FragCoord.xy), 0) + vec4(min(c, vec3(14)), 1);
}`;
const SHOW = `#version 300 es
precision highp float; uniform sampler2D before; out vec4 color;
void main() { vec4 t = texelFetch(before, ivec2(gl_FragCoord.xy), 0); vec3 c = t.rgb / t.a * .56; c = c * (1. + c * .18) / (1. + c * .42); c = pow(c, vec3(1. / 2.2)); color = vec4(mix(vec3(dot(c, vec3(.3, .59, .11))), c, 1.08), 1); }`;

/** What is on the table in each picture, where the camera is, and how big the picture is */
const SCENES: Record<string, { size: [number, number]; eye: number[]; aim: number[]; zoom: number; ground: string; put: string }> = {
  apple: { size: [960, 640], eye: [0, 3.3, 7.2], aim: [.12, .72, 0], zoom: 2.35, ground: '.66,.65,.63', put: 'vec3 q = p - vec3(-.62, .76, -.1); q.xy = rot(.12) * q.xy; apple(h, q); q = p - vec3(1.0, .72, .62); q.xz = rot(1.9) * q.xz; q.yz = rot(-.55) * q.yz; apple(h, q * 1.12); h.d *= .9;' },
  banana: { size: [960, 640], eye: [0, 3.6, 6.6], aim: [0, .5, .05], zoom: 2.75, ground: '.66,.65,.63', put: 'vec3 q = p - vec3(.05, .22, 0); q.xz = rot(-.32) * q.xz; bananas(h, q);' },
  grape: { size: [960, 640], eye: [0, 3.5, 6.8], aim: [-.08, .5, .1], zoom: 2.7, ground: '.66,.65,.63', put: 'vec3 q = p; q.xz = rot(.35) * q.xz; bunch(h, q);' },
  orange: { size: [960, 640], eye: [0, 3.4, 7.], aim: [0, .62, 0], zoom: 2.35, ground: '.66,.65,.63', put: 'vec3 q = p - vec3(-.78, .88, -.35); q.yz = rot(-.5) * q.yz; q.xy = rot(.4) * q.xy; round_(h, q, ORANGE, false); q = p - vec3(.95, .69, .5); q.yz = rot(.85) * q.yz; q.xy = rot(-.25) * q.xy; round_(h, q, ORANGE, true);' },
  lemon: { size: [960, 640], eye: [0, 3.4, 7.], aim: [0, .52, 0], zoom: 2.55, ground: '.66,.65,.63', put: 'vec3 q = p - vec3(-.68, .72, -.4); q.xz = rot(.5) * q.xz; q.xy = rot(1.5) * q.xy; round_(h, q, LEMON, false); q = p - vec3(.90, .57, .5); q.yz = rot(.85) * q.yz; q.xy = rot(-.25) * q.xy; round_(h, q, LEMON, true);' },
  avocado: { size: [960, 640], eye: [0, 3.5, 6.8], aim: [0, .42, .05], zoom: 2.5, ground: '.66,.65,.63', put: 'vec3 q = p - vec3(-.55, .64, -.62); q.xz = rot(.35) * q.xz; avocado(h, q, false); q = p - vec3(.45, .52, .62); q.xz = rot(-.25) * q.xz; q.yz = rot(.62) * q.yz; avocado(h, q, true);' },
  table: { size: [1440, 400], eye: [0, 3.9, 10.5], aim: [0, .62, 0], zoom: 3.05, ground: '.62,.55,.45', put: `vec3 q = p - vec3(-3.95, .76, .1); q.xy = rot(.12) * q.xy; apple(h, q); q = p - vec3(-1.75, .22, -.1); q.xz = rot(-.25) * q.xz; bananas(h, q); q = p - vec3(.72, .0, .0); q.xz = rot(.45) * q.xz; bunch(h, q);
    q = p - vec3(2.55, .88, -.5); q.yz = rot(-.5) * q.yz; round_(h, q, ORANGE, false); q = p - vec3(3.05, .69, .85); q.yz = rot(.85) * q.yz; round_(h, q, ORANGE, true); q = p - vec3(4.45, .64, .1); q.xz = rot(-.4) * q.xz; avocado(h, q, false); q = p - vec3(-2.95, .72, 1.05); q.xz = rot(.4) * q.xz; q.xy = rot(1.5) * q.xy; round_(h, q * 1.15, LEMON, false); h.d *= .87;` },
};

await mkdir(out, { recursive: true });
async function draw(name: string, tries = 6): Promise<void> {
  const s = SCENES[name]!, at = Date.now(), browser = await chromium.launch({ channel: 'chrome', args: ['--ignore-gpu-blocklist', '--enable-gpu'] }), page = await browser.newPage();
  const url = await page.evaluate(async ({ s, COMMON, SHOW, RAYS }) => {
    const [w, h] = s.size, c = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('webgl2', { preserveDrawingBuffer: true })!; g.getExtension('EXT_color_buffer_float');
    const make = (source: string) => { const p = g.createProgram(); for (const [t, src] of [[g.VERTEX_SHADER, '#version 300 es\nvoid main() { gl_Position = vec4(gl_VertexID == 1 ? 3 : -1, gl_VertexID == 2 ? 3 : -1, 0, 1); }'], [g.FRAGMENT_SHADER, source]] as const) { const x = g.createShader(t)!; g.shaderSource(x, src); g.compileShader(x); if (!g.getShaderParameter(x, g.COMPILE_STATUS)) throw new Error(`shader ${t}, lost ${g.isContextLost()}: ${g.getShaderInfoLog(x)}`); g.attachShader(p, x); } g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(`link, lost ${g.isContextLost()}: ${g.getProgramInfoLog(p)}`); return p; };
    const work = make(COMMON.replace('GROUND', `vec3(${s.ground})`) + `\nHit scene(vec3 p) { Hit h = Hit(9., 0, p); ${s.put} return h; }`), show = make(SHOW);
    // Grapes push each other apart and fall until they lie still. The same numbers every time.
    let r = 11; const rand = () => (r = (r * 16807) % 2147483647) / 2147483647, all = Array.from({ length: 40 }, (_, i) => { const t = i / 39, f = i * 2.4; return [-.9 + 2. * t + (rand() - .5) * .2, .6 + Math.sin(f) * .5 * (1 - t * .7), Math.cos(f) * .5 * (1 - t * .7), .2 + rand() * .05]; });
    for (let k = 0; k < 1500; k++) for (const a of all) {
      const t = (a[0]! + .9) / 2; a[1]! += (.5 - .28 * t - a[1]!) * .012 - .002; a[2]! *= .988; a[0]! += (.05 - a[0]!) * .0035;
      for (const b of all) if (a !== b) { const d = [0, 1, 2].map((i) => a[i]! - b[i]!), l = Math.hypot(...d) || 1, o = a[3]! + b[3]! - .025 - l; if (o > 0) for (let i = 0; i < 3; i++) { a[i]! += d[i]! / l * o * .25; b[i]! -= d[i]! / l * o * .25; } }
      if (a[1]! < a[3]!) a[1] = a[3]!;
    }
    const pair = [0, 1].map(() => { const t = g.createTexture(), f = g.createFramebuffer(); g.bindTexture(g.TEXTURE_2D, t); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA32F, w, h, 0, g.RGBA, g.FLOAT, null); for (const k of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D, k, g.NEAREST); g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0); return { t, f }; });
    g.viewport(0, 0, w, h); g.useProgram(work); const u = (n: string) => g.getUniformLocation(work, n);
    g.uniform2f(u('size'), w, h); g.uniform3fv(u('eye'), s.eye); g.uniform3fv(u('aim'), s.aim); g.uniform1f(u('zoom'), s.zoom); g.uniform4fv(u('grapes'), all.flat());
    for (let i = 0; i < RAYS; i++) { g.bindFramebuffer(g.FRAMEBUFFER, pair[i % 2]!.f); g.bindTexture(g.TEXTURE_2D, pair[(i + 1) % 2]!.t); g.uniform1i(u('frame'), i); g.drawArrays(g.TRIANGLES, 0, 3); if (i % 8 === 7) { g.readPixels(0, 0, 1, 1, g.RGBA, g.FLOAT, new Float32Array(4)); await new Promise((ok) => setTimeout(ok, 0)); } }
    g.bindFramebuffer(g.FRAMEBUFFER, null); g.bindTexture(g.TEXTURE_2D, pair[(RAYS - 1) % 2]!.t); g.useProgram(show); g.drawArrays(g.TRIANGLES, 0, 3);
    const middle = new Float32Array(4); g.bindFramebuffer(g.FRAMEBUFFER, pair[(RAYS - 1) % 2]!.f); g.readPixels(w >> 1, h >> 1, 1, 1, g.RGBA, g.FLOAT, middle); if (g.isContextLost() || middle[3] !== RAYS) throw new Error(`lost ${g.isContextLost()}: gl error ${g.getError()}, ${g.checkFramebufferStatus(g.FRAMEBUFFER) === g.FRAMEBUFFER_COMPLETE}, middle ${[...middle]}`);
    return c.toDataURL('image/png');
  }, { s, COMMON, SHOW, RAYS }).catch((e: Error) => { if (tries === 1 || !/lost \w+: (null)?\s*$/m.test(e.message.split('\n')[0]!)) throw e; }); // on a busy computer the graphics card sometimes refuses without a reason
  await browser.close();
  if (!url) return draw(name, tries - 1);
  await writeFile(join(out, `${name}.png`), Buffer.from(url.split(',')[1]!, 'base64')); console.log(name, `${((Date.now() - at) / 1000).toFixed(1)}s`);
}
if (!into) for (const name of Object.keys(SCENES)) { if (!only || only.includes(name)) await draw(name); }
else {
  const browser = await chromium.launch({ channel: 'chrome' }), page = await browser.newPage(), photos: Record<string, string> = {};
  for (const [name, { size: [w, h] }] of Object.entries(SCENES)) photos[name] = await page.evaluate(async ({ src, w, h }) => { const i = new Image(); i.src = src; await i.decode(); const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(i, 0, 0, w, h); return c.toDataURL('image/webp', 0.82); }, { src: `data:image/png;base64,${(await readFile(join(out, `${name}.png`))).toString('base64')}`, w: Math.round(w * 0.9), h: Math.round(h * 0.9) });
  await browser.close();
  const shop = await readFile(into, 'utf8'), next = shop.replace(/^const PHOTO = .*$/m, () => `const PHOTO = ${JSON.stringify(photos)};`);
  await writeFile(into, next); console.log(Object.entries(photos).map(([k, v]) => `${k} ${Math.round(v.length / 1024)} KB`).join(', '), `| the shop is ${Math.round(next.length / 1024)} KB`);
}
