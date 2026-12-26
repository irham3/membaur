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
varying vec2 q; varying vec4 k; ${NOISE}
float ell(vec2 p, vec2 r){ float a=length(p/r), b=length(p/(r*r)); return a*(a-1.)/max(b,1e-4); }
float smin(float a, float b, float s){ float h=clamp(.5+.5*(b-a)/s,0.,1.); return mix(b,a,h)-s*h*(1.-h); }
void main(){
  vec2 p = q*vec2(.5,1.), n = p+k.w;
  float d = smin(ell(p-vec2(.03,.34), vec2(.35,.60)), ell(p-vec2(-.02,-.56), vec2(.285,.40)), .34);
  // Snow breaks unevenly at the edge, so no two prints have the same outline.
  d += (noise(n*4.5)-.5)*.13 + (noise(n*11.)-.5)*.07;
  float sole = 1.-smoothstep(-.17, .05, d);
  float lug = smoothstep(.25,.6, abs(sin((p.y+abs(p.x)*.5)*9.)))*smoothstep(-.09,-.19,d);
  float heel = smoothstep(.02,.09, abs(p.y+.17));
  float depth = sole*(.76+.16*lug+.16*(noise(n*7.)-.5))*mix(.74,1.,heel);
  float rim = smoothstep(.52,.02,d)*smoothstep(-.12,.16,d)*(.05+.9*noise(n*2.6));
  float crumb = smoothstep(.66,.80,noise(n*8.))*smoothstep(.60,.12,d)*smoothstep(.0,.08,d);
  gl_FragColor = vec4(depth, min(1., rim*.75+crumb*.4), k.y*sole, 1.)*vec4(vec3(k.z),1.); }`

export const LIGHT_F = `
varying vec2 v; uniform sampler2D prints, ground, steel; uniform vec2 size; uniform vec3 plate; uniform float px; uniform vec4 calm;
${NOISE}
const vec3 SUN = vec3(-.86,-.5,.92), SUNLIGHT = vec3(.555,.522,.478), SKY = vec3(.285,.322,.375);
float disc(vec2 p){ return plate.z<=0. ? 0. : 1.-smoothstep(plate.z-1.6, plate.z, length(p-plate.xy)); }
float quiet(vec2 p){ return 1.-.8*smoothstep(1.25,.6, length((p-calm.xy)/max(calm.zw,vec2(1.)))); }
// Snow pushed up against the plate.
float bank(vec2 p){ if(plate.z<=0.) return 0.; float d=(length(p-plate.xy)-plate.z)/px; return d<-3. ? 0. : exp(-d*d/110.)*(.6+5.5*noise(p/(19.*px))*(.55+.45*noise(p/(6.*px)+5.))); }
float high(vec2 p){ vec2 at=vec2(p.x/size.x, 1.-p.y/size.y); vec4 t=texture2D(prints, at);
  return (t.g*1.5*(1.-t.r) - t.r*6.2 + texture2D(ground, at).a*quiet(p)*(1.-t.r) + bank(p) + disc(p)*17.)*px; }
void main(){
  vec2 p = vec2(v.x, 1.-v.y)*size; float e = .75;
  vec4 t = texture2D(prints, v);
  vec2 slope = vec2(high(p+vec2(e,0))-high(p-vec2(e,0)), high(p+vec2(0,e))-high(p-vec2(0,e)))/(2.*e);
  vec3 n = normalize(vec3(-(slope*.8 + texture2D(ground, v).gb*quiet(p)), 1.)), s = normalize(SUN);
  // Shadow: walk toward the sun and see whether anything stands above the ray.
  float here = high(p), shade = 0., rise = SUN.z/length(SUN.xy), jitter = hash(p+3.7); vec2 dir = normalize(SUN.xy);
  for(int i=0;i<26;i++){ float l=(float(i)+jitter)*.95*px; shade = max(shade, smoothstep(0., 1.7*px, high(p+dir*l)-(here+l*rise))); }
  // Sky light that the walls of a print or the plate keep out.
  float shut = 0.;
  for(int i=0;i<12;i++){ float a=float(i)*2.4+jitter*6.28, l=(1.5+float(i)*.85)*px; shut += clamp((high(p+vec2(cos(a),sin(a))*l)-here)/l, 0., 1.4); }
  float open = 1.-clamp(shut/12.*.95, 0., .72);
  float sun = clamp(max(dot(n,s),0.)/s.z, 0., 1.17)*(1.-shade);
  // Snow passes some light on, so its shadows are never dead.
  vec3 light = SUNLIGHT*sun + SKY*open*(.82+.18*n.z) + vec3(.045,.052,.060)*t.r;
  light *= 1.+(hash(floor(p))-.5)*.035;
  light *= mix(vec3(1.), vec3(.80,.83,.88), .55*smoothstep(.25,1.15,distance(v,vec2(.42,.62))));
  vec3 snow = light, dyed = light*vec3(.84,.022,.012)+vec3(.05,0.,0.)*open;
  vec3 col = pow(clamp(mix(snow, dyed, smoothstep(.12,.5,t.b)),0.,1.), vec3(1./2.2));
  if(plate.z>0.){ vec2 r=p-plate.xy; vec4 m=texture2D(steel, .5+vec2(r.x,-r.y)/(plate.z*2.08));
    float over = smoothstep(.45,.8,noise(p/(24.*px))+.12*noise(p/(3.*px)))*.02*plate.z;
    col = mix(col, m.rgb, m.a*(1.-smoothstep(plate.z-over-1.8*px, plate.z-over, length(r)))); }
  gl_FragColor = vec4(col,1.); }`

export const GROUND_F = `
varying vec2 v; uniform vec2 size; uniform float px, seed; ${NOISE}
// Loose lumps lying on the surface.
float lumps(vec2 p){ float h=0.; for(int k=0;k<2;k++){ float cell=k==0?17.:41.; vec2 c=floor(p/cell); for(int j=-1;j<2;j++) for(int i=-1;i<2;i++){ vec2 at=c+vec2(i,j); float pick=hash(at+float(k)*31.); if(pick>.09) continue; vec2 o=(at+vec2(hash(at+5.),hash(at+11.)))*cell; float r=(k==0?1.1:2.0)*(.5+10.*pick); float d=length(p-o)*(.8+.5*noise(p/2.+at))/r; h=max(h, r*.62*sqrt(max(0.,1.-d*d))); } } return h; }
float land(vec2 p){ vec2 w=p+26.*vec2(fbm(p/190.),fbm(p/170.+9.)); float drift=noise(w/420.)*96.+noise(w/170.+4.)*30.; float ridge=noise(vec2(w.x*.9+w.y*.42, w.y*.9-w.x*.42)/vec2(150.,46.))*7.; float rough=.35+.9*noise(p/75.+3.); float fine=noise(p/13.)*.55+noise(p/5.)*.42+noise(p/2.3)*.34+noise(p/1.25)*.22; return drift+ridge+fine*rough; }
void main(){ vec2 p=vec2(v.x,1.-v.y)*size/px+seed; float e=.9; gl_FragColor=vec4(0.,(land(p+vec2(e,0))-land(p-vec2(e,0)))/(2.*e),(land(p+vec2(0,e))-land(p-vec2(0,e)))/(2.*e),lumps(p)); }`
