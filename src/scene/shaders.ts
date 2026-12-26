// Snow seen from above. Boot prints go into a height map, which is then lit by a low sun.
export const QUAD = 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }'
const NOISE = `
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
vec2 way(vec2 p){ float a=hash(p)*6.2832; return vec2(cos(a),sin(a)); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p), u=f*f*f*(f*(f*6.-15.)+10.); return .5+.72*mix(mix(dot(way(i),f),dot(way(i+vec2(1,0)),f-vec2(1,0)),u.x),mix(dot(way(i+vec2(0,1)),f-vec2(0,1)),dot(way(i+vec2(1,1)),f-vec2(1,1)),u.x),u.y); }
float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<5;i++){ s+=a*noise(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.; a*=.5; } return s; }`

export const PRINT_V = `
attribute vec4 pose; attribute vec4 kind; uniform vec2 size; varying vec2 q; varying vec4 k;
void main(){ q = position.xy*1.5; k = kind; float c=cos(pose.z), s=sin(pose.z);
  vec2 local = q*vec2(.5*kind.x, 1.)*pose.w; vec2 p = pose.xy + vec2(c*local.x - s*local.y, s*local.x + c*local.y);
  gl_Position = vec4(p.x/size.x*2.-1., 1.-p.y/size.y*2., 0., 1.); }`
export const PRINT_F = `
varying vec2 q; varying vec4 k;
float ell(vec2 p, vec2 r){ float a=length(p/r), b=length(p/(r*r)); return a*(a-1.)/max(b,1e-4); }
float smin(float a, float b, float s){ float h=clamp(.5+.5*(b-a)/s,0.,1.); return mix(b,a,h)-s*h*(1.-h); }
void main(){
  vec2 p = q*vec2(.5,1.);
  float d = smin(ell(p-vec2(.03,.34), vec2(.35,.60)), ell(p-vec2(-.02,-.56), vec2(.285,.40)), .34);
  float sole = 1.-smoothstep(-.13, .03, d);
  float lug = smoothstep(.25,.6, abs(sin((p.y+abs(p.x)*.5)*11.)))*smoothstep(-.09,-.17,d);
  float heel = smoothstep(.02,.07, abs(p.y+.17));
  float depth = sole*(.80+.20*lug)*mix(.72,1.,heel);
  float rim = smoothstep(.34,.02,d)*smoothstep(-.06,.10,d);
  gl_FragColor = vec4(depth, rim, k.y*sole, 1.)*vec4(vec3(k.z),1.); }`

export const LIGHT_F = `
varying vec2 v; uniform sampler2D prints, ground; uniform vec2 size; uniform vec3 plate; uniform vec2 sun; uniform float time, px, flakes, dusk; uniform vec4 calm;
${NOISE}
float disc(vec2 p){ return plate.z<=0. ? 0. : 1.-smoothstep(plate.z-1.6, plate.z, length(p-plate.xy)); }
float tracks(vec2 p){ vec4 t=texture2D(prints, vec2(p.x/size.x, 1.-p.y/size.y)); return t.g*.75*px*(1.-t.r) - t.r*4.6*px; }
float high(vec2 p){ return tracks(p) + disc(p)*13.*px; }
void main(){
  vec2 p = vec2(v.x, 1.-v.y)*size; float e = .75;
  vec4 t = texture2D(prints, v);
  float plateIn = disc(p);
  float quiet = 1.-.8*smoothstep(1.25,.6, length((p-calm.xy)/max(calm.zw,vec2(1.))));
  vec2 g0 = texture2D(ground, v).gb;
  vec2 slope = vec2(high(p+vec2(e,0))-high(p-vec2(e,0)), high(p+vec2(0,e))-high(p-vec2(0,e)))/(2.*e);
  float grain = hash(floor(p*2.))-.5;
  vec2 total = slope*.85 + g0*quiet;
  vec3 n = normalize(vec3(-total, 1.));
  vec3 s = normalize(vec3(sun, .80));
  // Shadow: walk toward the sun and see whether anything stands above the ray.
  float here = high(p), shade = 0., rise = s.z/length(s.xy); vec2 dir = normalize(s.xy);
  float jitter = hash(p+3.7);
  for(int i=0;i<22;i++){ float l = (float(i)+jitter)*1.15*px; float over = high(p+dir*l)-(here+l*rise); shade = max(shade, smoothstep(0., 1.3*px, over)); }
  float lit = max(dot(n,s),0.)/s.z;
  vec3 warm = vec3(.952,.956,.96), cool = vec3(.60,.635,.685);
  float light = clamp(.16+lit*.84, 0., 1.22)*(1.-shade*.72);
  vec3 col = mix(cool*.78, warm, clamp(light,0.,1.)) + max(light-1.,0.)*.22;
  col *= 1.-t.r*.13;
  col += grain*.016;
  vec3 red = mix(vec3(.42,.025,.02), vec3(.90,.13,.075), clamp(light,0.,1.));
  col = mix(col, red, smoothstep(.15,.6,t.b));
  // The plate: turned steel, so the highlight fans out from the centre.
  if(plate.z>0.){ vec2 r=p-plate.xy; float a=atan(r.y,r.x), rad=length(r)/plate.z;
    float turn = noise(vec2(rad*150., a*1.2))*.5+noise(vec2(rad*420., 3.))*.5;
    float fan = pow(abs(cos(a-atan(sun.y,sun.x)-1.5708)), 7.);
    float fan2 = pow(abs(cos(a-atan(sun.y,sun.x)-.55)), 26.);
    vec3 steel = vec3(.105,.112,.122)*(.86+.34*turn) + vec3(.20,.21,.225)*fan*(.45+.75*turn)*smoothstep(.05,.5,rad) + vec3(.09)*fan2*rad;
    float groove = smoothstep(.012,.0,abs(rad-.9)); steel *= 1.-.6*groove; steel += vec3(.10)*smoothstep(.01,.0,abs(rad-.914));
    float bevel = smoothstep(.965,.985,rad); steel = mix(steel, vec3(.16)+vec3(.62)*max(dot(normalize(r),normalize(sun)),0.), bevel);
    float dust = smoothstep(.70,.80, fbm(p/(38.*px))*.8+.34*smoothstep(.72,1.,rad)+.16*dot(normalize(r),-normalize(sun))); vec3 snow = warm*(.88+.12*noise(p/3.));
    steel = mix(steel, snow, dust*smoothstep(.74,.94,rad)*(1.-bevel*.4)*.9);
    col = mix(col, steel, plateIn);
    float foot = smoothstep(9.*px,0.,length(r)-plate.z)*(1.-plateIn); col *= 1.-foot*.2; }
  // A little snow in the air, close to the lens.
  for(int i=0;i<2;i++){ float z=float(i); vec2 f=p/(170.*px+z*90.*px)+vec2(time*(.028+z*.02), -time*(.075+z*.03)); vec2 c=floor(f); float h=hash(c+z*17.); vec2 o=fract(f)-.5-(vec2(hash(c+3.),hash(c+9.))-.5)*.7; col=mix(col, vec3(1.), flakes*step(.55,h)*smoothstep(.017,.004,length(o))*.75); }
  col = mix(col, col*vec3(.80,.83,.88), dusk*smoothstep(.2,1.1,distance(v,vec2(.42,.62))));
  gl_FragColor = vec4(col,1.); }`

export const GROUND_F = `
varying vec2 v; uniform vec2 size; uniform float px, seed; ${NOISE}
float land(vec2 p){ p=p/px+seed; vec2 w=p+26.*vec2(fbm(p/190.),fbm(p/170.+9.)); float drift=noise(w/420.)*150.+noise(w/170.+4.)*34.; float ridge=noise(vec2(w.x*.9+w.y*.42, w.y*.9-w.x*.42)/vec2(150.,38.))*9.; float fine=noise(p/9.)*.7+noise(p/3.4)*.36+noise(p/1.7)*.2; return (drift+ridge+fine)*px; }
void main(){ vec2 p=vec2(v.x,1.-v.y)*size; float e=1.1*px; gl_FragColor=vec4(land(p),(land(p+vec2(e,0))-land(p-vec2(e,0)))/(2.*e),(land(p+vec2(0,e))-land(p-vec2(0,e)))/(2.*e),1.); }`
