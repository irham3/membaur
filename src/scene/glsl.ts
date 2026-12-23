export const COMMON = /* glsl */ `
  uniform vec3 uSun;
  uniform float uTime;
  const vec3 SHADE = vec3(.60, .715, .90);
  const vec3 LIT = vec3(1., .968, .925);
  const vec3 HAZE = vec3(.99, .925, .87);

  float drift(vec2 p) {
    return .34 * sin(p.x * .11 + 1.3) * cos(p.y * .09) + .16 * sin(p.x * .23 + p.y * .17);
  }
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
  }
  float fbm(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 7.1; a *= .5; } return s; }

  vec3 snowColour(float ndl, float shadow) {
    float lit = smoothstep(.02, .62, ndl) * (1. - shadow);
    return mix(SHADE, LIT, lit);
  }
  float haze(float distance) { return smoothstep(26., 105., distance) * .85; }
`;

export const GROUND_VERTEX = /* glsl */ `
  ${COMMON}
  varying vec3 vWorld;
  void main() {
    vec3 p = position;
    p.y = drift(p.xz);
    vWorld = p;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
  }
`;

export const GROUND_FRAGMENT = /* glsl */ `
  ${COMMON}
  varying vec3 vWorld;
  float ripple(vec2 p) {
    vec2 q = mat2(.94, -.34, .34, .94) * p;
    return .075 * fbm(q * vec2(.45, 1.5)) + .012 * fbm(p * 7.);
  }
  void main() {
    vec2 p = vWorld.xz;
    float distance = length(vWorld - cameraPosition);
    float e = .06 + distance * .003;
    float detail = 1. - smoothstep(18., 60., distance);
    float h = drift(p), r = ripple(p);
    vec2 slope = vec2(drift(p + vec2(e, 0.)) - h, drift(p + vec2(0., e)) - h) / e
      + detail * vec2(ripple(p + vec2(e, 0.)) - r, ripple(p + vec2(0., e)) - r) / e;
    vec3 n = normalize(vec3(-slope.x, 1., -slope.y));
    vec3 colour = snowColour(dot(n, uSun), 0.);
    vec3 view = normalize(cameraPosition - vWorld);
    vec3 bounce = normalize(uSun + view);
    float glint = step(.9965, hash(floor(p * 34.))) * detail;
    glint *= .5 + .5 * sin(uTime * 1.6 + hash(floor(p * 34.) + 3.) * 40.);
    colour += glint * .22;
    colour += vec3(.10, .045, -.03) * pow(max(dot(n, bounce), 0.), 14.);
    gl_FragColor = vec4(mix(colour, HAZE, haze(distance)), 1.);
  }
`;

export const PRINT_VERTEX = /* glsl */ `
  ${COMMON}
  attribute vec4 aPlace; // x, z, heading, order along the walk
  attribute vec4 aLook;  // half length, freshness, foot (-1 or 1), amount
  uniform float uProgress, uVisible, uLift;
  uniform vec4 uPicked;
  varying vec2 vLocal, vSun;
  varying float vDepth, vFoot, vPicked, vDistance;
  float same(float picked) {
    return picked <= 0. ? 0. : step(abs(aLook.w - picked), max(.01, picked * .006) + picked * 1e-6);
  }
  void main() {
    vec2 q = position.xy * 1.55;
    vec2 forward = vec2(sin(aPlace.z), cos(aPlace.z)), side = vec2(forward.y, -forward.x);
    vec2 at = aPlace.xy + (side * q.x + forward * q.y) * aLook.x;
    float pressed = smoothstep(0., .035, uProgress * 1.035 - aPlace.w);
    vDepth = aLook.y * pressed * uVisible;
    vLocal = q; vFoot = aLook.z;
    vSun = vec2(dot(uSun.xz, side), dot(uSun.xz, forward));
    vPicked = max(max(same(uPicked.x), same(uPicked.y)), max(same(uPicked.z), same(uPicked.w)));
    vec3 world = vec3(at.x, drift(at) + .015 + uLift, at.y);
    vDistance = length(world - cameraPosition);
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
    gl_Position.z -= .0009 * gl_Position.w;
    if (vDepth < .02) gl_Position = vec4(2., 2., 2., 1.);
  }
`;

export const PRINT_FRAGMENT = /* glsl */ `
  ${COMMON}
  uniform vec3 uTint;
  uniform float uTinted;
  varying vec2 vLocal, vSun;
  varying float vDepth, vFoot, vPicked, vDistance;

  float sole(vec2 p) {
    p.x = p.x * vFoot - .07 * p.y * p.y;
    p.y += .55;
    p.x = abs(p.x);
    float h = 1.02, r1 = .27, r2 = .37, b = (r1 - r2) / h, a = sqrt(1. - b * b), k = dot(p, vec2(-b, a));
    float d = k < 0. ? length(p) - r1 : k > a * h ? length(p - vec2(0., h)) - r2 : dot(p, vec2(a, b)) - r1;
    float waist = .07 * exp(-pow((p.y - .38) / .2, 2.));
    return d + waist;
  }
  float height(vec2 p) {
    float d = sole(p);
    float wall = smoothstep(.05, -.09, d);
    float rim = .07 * exp(-pow((d - .12) / .085, 2.));
    float tread = .035 * sin(p.y * 30.) * smoothstep(-.06, -.12, d);
    return vDepth * (rim - .42 * wall + tread);
  }
  void main() {
    vec2 p = vLocal;
    float d = sole(p), h = height(p);
    const float e = .025;
    vec2 slope = vec2(height(p + vec2(e, 0.)) - height(p - vec2(e, 0.)), height(p + vec2(0., e)) - height(p - vec2(0., e))) / (2. * e);
    vec3 n = normalize(vec3(-slope.x, 1., -slope.y));
    float ndl = n.x * vSun.x + n.y * uSun.y + n.z * vSun.y;
    vec2 toward = normalize(vSun); float rise = uSun.y / length(vSun), shadow = 0.;
    for (int i = 1; i <= 8; i++) {
      float t = float(i) * .1;
      shadow = max(shadow, smoothstep(0., .07, height(p + toward * t) - h - rise * t));
    }
    float soft = .03 + fwidth(d);
    float inside = smoothstep(soft, -soft, d);
    vec3 colour = snowColour(ndl, shadow) - inside * vDepth * vec3(.13, .10, .045);
    float tint = max(uTinted, vPicked) * inside;
    float lit = smoothstep(.02, .62, ndl) * (1. - shadow);
    colour = mix(colour, uTint * (.74 + .5 * lit), tint * .94);
    float edge = min(1., (1.55 - max(abs(p.x), abs(p.y))) * 6.);
    float alpha = max(inside, smoothstep(.42, .1, d) * .9) * edge * smoothstep(0., .25, vDepth);
    gl_FragColor = vec4(mix(colour, HAZE, haze(vDistance) * (1. - tint * .6)), alpha);
  }
`;

export const SKY_VERTEX = /* glsl */ `
  varying vec3 vRay;
  void main() { vRay = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }
`;

export const SKY_FRAGMENT = /* glsl */ `
  ${COMMON}
  varying vec3 vRay;
  void main() {
    vec3 ray = normalize(vRay);
    float up = max(ray.y, 0.);
    vec3 colour = mix(HAZE, vec3(.985, .93, .88), smoothstep(0., .09, up));
    colour = mix(colour, vec3(.80, .885, .965), smoothstep(.06, .34, up));
    colour = mix(colour, vec3(.66, .80, .94), smoothstep(.3, .9, up));
    vec3 sun = normalize(uSun * vec3(1., .42, 1.));
    float near = max(dot(ray, sun), 0.);
    colour += vec3(.16, .055, -.05) * pow(near, 9.);
    colour = mix(colour, vec3(1., .985, .93), smoothstep(.9991, .9995, near));
    colour += vec3(.22, .13, .03) * pow(near, 260.);
    vec2 sheet = ray.xz / (up + .12);
    float cloud = smoothstep(.52, .86, fbm(sheet * vec2(.55, 1.7) + vec2(uTime * .012, 0.)));
    cloud *= smoothstep(.03, .16, up) * (1. - smoothstep(.45, .8, up));
    colour = mix(colour, vec3(1., .955, .92), cloud * .75);
    gl_FragColor = vec4(colour, 1.);
  }
`;
