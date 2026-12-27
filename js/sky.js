// Gasbag's 3D sky. Plain WebGL2, no libraries.
// One class draws both the full landscape and the single-balloon preview.
import { W, H, GORES, width, paint, hash } from './art.js';

const LAYERS = 32;
const glsl = String.raw;

const COMMON = glsl`#version 300 es
precision highp float;
precision highp sampler2DArray;
uniform mat4 uVP; uniform vec3 uEye, uSun; uniform float uTime, uFog;
const vec3 HAZE = vec3(.988,.835,.545);
const vec3 SUNC = vec3(1.0,.93,.78);
vec3 fog(vec3 c, float d){ return mix(c, HAZE, (1.-exp(-d*uFog)) ); }
`;
const NOISE = glsl`
float h2(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
float river(float z){ return -14.+sin(z*.045)*11.+sin(z*.11+1.)*3.5; }
float land(vec2 p){
  float far=smoothstep(-55.,-150.,p.y);
  float h=n2(p*.028)*2.4*smoothstep(10.,-60.,p.y)+far*(n2(p*.021+7.)*26.+n2(p*.05)*7.);
  return h*smoothstep(2.,16.,abs(p.x-river(p.y)));
}`;

const SKY_VS = glsl`#version 300 es
in vec2 aP; out vec2 vP; void main(){ vP=aP; gl_Position=vec4(aP,.9999,1); }`;
const SKY_FS = COMMON + glsl`
in vec2 vP; out vec4 o; uniform mat4 uInv; uniform float uPlain;
void main(){
  vec4 w=uInv*vec4(vP,1,1); vec3 d=normalize(w.xyz/w.w-uEye);
  float t=clamp(d.y*1.55+.04,0.,1.);
  vec3 c=mix(HAZE, vec3(.965,.690,.215), smoothstep(0.,.5,t));
  c=mix(c, vec3(.925,.560,.150), smoothstep(.45,1.1,t));
  float s=dot(d,uSun);
  c=mix(c, vec3(1.,.955,.83), smoothstep(.9965,.9972,s));
  c+=vec3(.10,.09,.06)*pow(max(s,0.),26.);
  if(uPlain>.5) c=mix(vec3(.985,.80,.42), vec3(.965,.690,.215), smoothstep(-1.,1.,vP.y));
  o=vec4(c,1);
}`;

const LAND_VS = COMMON + NOISE + glsl`
in vec2 aP; out vec3 vW; out vec3 vN;
void main(){
  vec2 p=aP; float e=.8; float h=land(p);
  vN=normalize(vec3(land(p-vec2(e,0))-land(p+vec2(e,0)), 2.*e, land(p-vec2(0,e))-land(p+vec2(0,e))));
  vW=vec3(p.x,h,p.y); gl_Position=uVP*vec4(vW,1);
}`;
const LAND_FS = COMMON + NOISE + glsl`
in vec3 vW; in vec3 vN; out vec4 o; uniform vec4 uShade[24]; uniform int uShadeN;
void main(){
  vec2 p=vW.xz; float d=distance(vW,uEye);
  // patchwork fields: rows of uneven plots
  vec2 q=mat2(.94,-.34,.34,.94)*p; float row=floor(q.y/9.); float wob=h2(vec2(row,3.));
  float cw=9.+wob*8.; float cx=q.x/cw+wob*7.; vec2 id=vec2(floor(cx),row); float r=h2(id);
  vec3 c = r<.2?vec3(.36,.45,.16): r<.4?vec3(.16,.36,.24): r<.55?vec3(.56,.57,.20): r<.7?vec3(.78,.55,.16): r<.82?vec3(.52,.27,.14): r<.92?vec3(.23,.43,.27):vec3(.66,.36,.30);
  float ang=h2(id+9.)*3.14; vec2 dr=vec2(cos(ang),sin(ang));
  float fade=smoothstep(75.,25.,d);
  c*=1.+.13*fade*sin(dot(q,dr)*6.2)*step(.25,r);
  c*=.93+.14*n2(p*.6);
  vec2 f=vec2(fract(cx)*cw,fract(q.y/9.)*9.); float edge=min(min(f.x,cw-f.x),min(f.y,9.-f.y));
  c=mix(vec3(.10,.23,.16),c,smoothstep(.18,.42+.004*d,edge));
  float rv=abs(p.x-river(p.y));
  c=mix(c,vec3(.75,.66,.38),smoothstep(3.1,2.7,rv));
  c=mix(c,mix(vec3(.36,.60,.60),vec3(.62,.80,.74),.5+.5*sin(p.y*1.7+uTime*.7+sin(p.x*1.3))),smoothstep(2.5,2.3,rv));
  float hill=smoothstep(3.,9.,vW.y); c=mix(c,mix(vec3(.19,.36,.25),vec3(.33,.42,.2),n2(p*.12)),hill);
  float l=max(dot(normalize(vN),uSun),0.);
  c*=vec3(.50,.46,.55)+SUNC*l*1.25;
  for(int i=0;i<uShadeN;i++){ vec2 s=(p-uShade[i].xy)/vec2(uShade[i].z*1.35,uShade[i].z); c*=1.-uShade[i].w*smoothstep(1.2,.5,length(s)); }
  o=vec4(fog(c,d),1);
}`;

const BAG_VS = COMMON + glsl`
in vec3 aP; in vec3 aN; in vec2 aUV; in vec4 iA; in vec4 iB;  // iA: xyz,scale  iB: yaw,layer,flame,tilt
out vec3 vW,vN; out vec2 vUV; flat out float vLayer; out float vFlame; out float vY;
void main(){
  float c=cos(iB.x),s=sin(iB.x); mat3 r=mat3(c,0,-s,0,1,0,s,0,c);
  float t=iB.w; mat3 k=mat3(cos(t),sin(t),0,-sin(t),cos(t),0,0,0,1);
  vec3 p=aP; float breathe=1.+.006*sin(uTime*1.3+iA.x*3.+aP.y*4.); p.xz*=breathe;
  vW=iA.xyz+k*(r*p)*iA.w; vN=k*(r*aN); vUV=aUV; vLayer=iB.y; vFlame=iB.z; vY=aP.y;
  gl_Position=uVP*vec4(vW,1);
}`;
const BAG_FS = COMMON + glsl`
in vec3 vW,vN; in vec2 vUV; flat in float vLayer; in float vFlame; in float vY; out vec4 o; uniform sampler2DArray uTex;
void main(){
  vec3 n=normalize(vN), v=normalize(uEye-vW); if(!gl_FrontFacing) n=-n;
  vec3 c=texture(uTex,vec3(vUV,vLayer)).rgb; c=c*c*(.7+.3*c)+c*.0;
  float nl=dot(n,uSun); float wrap=clamp((nl+.35)/1.35,0.,1.);
  vec3 amb=mix(vec3(.30,.26,.20),vec3(.50,.45,.46),n.y*.5+.5);
  vec3 l=amb+SUNC*wrap*1.02;
  l+=vec3(1.,.55,.22)*pow(clamp(dot(-v,uSun)*.5+.5,0.,1.),3.)*.30;         // sun through nylon
  l+=vec3(1.9,.95,.30)*vFlame*smoothstep(1.,-1.25,vY)*.9;                   // burner glow
  c*=l;
  vec3 h=normalize(v+uSun); c+=vec3(1.,.93,.8)*pow(max(dot(n,h),0.),46.)*.20;
  c+=vec3(1.,.82,.5)*pow(1.-max(dot(n,v),0.),4.)*.16;
  float seam=abs(fract(vUV.x*${GORES}.0)-.5)*2.; c*=1.-.20*smoothstep(.90,1.,seam);
  c=pow(clamp(c,0.,1.3),vec3(1./1.75));
  c=min(c,vec3(1.));
  o=vec4(mix(c,HAZE,1.-exp(-distance(vW,uEye)*uFog*.8)),1);
}`;

const PART_VS = COMMON + glsl`
in vec3 aP; in vec3 aN; in vec4 aC; in vec4 iA; in vec4 iB; out vec3 vW,vN; out vec4 vC; out float vF; out vec3 vL;
void main(){
  float c=cos(iB.x),s=sin(iB.x); mat3 r=mat3(c,0,-s,0,1,0,s,0,c);
  float t=iB.w; mat3 k=mat3(cos(t),sin(t),0,-sin(t),cos(t),0,0,0,1);
  vec3 p=aP; if(aC.a<.5){ float f=iB.z*(.86+.14*sin(uTime*31.+iA.x)); p=vec3(p.x*(.5+.5*f),-1.62+(p.y+1.62)*f,p.z*(.5+.5*f)); if(f<.03) p=vec3(0,-1.62,0); }
  vL=aP; vW=iA.xyz+k*(r*p)*iA.w; vN=k*(r*aN); vC=aC; vF=iB.z; gl_Position=uVP*vec4(vW,1);
}`;
const PART_FS = COMMON + glsl`
in vec3 vW,vN; in vec4 vC; in float vF; in vec3 vL; out vec4 o;
void main(){
  if(vC.a<.5){ o=vec4(mix(vec3(1.,.98,.80),vec3(1.,.55,.12),smoothstep(-1.6,-1.0,vL.y)),1); return; }
  vec3 n=normalize(vN); float l=clamp((dot(n,uSun)+.3)/1.3,0.,1.); vec3 c=vC.rgb;
  if(vL.y<-1.74) c*=.82+.22*step(.5,fract(vL.y*26.+step(.5,fract((vL.x+vL.z)*13.))*.5));
  c*=vec3(.55,.5,.52)+SUNC*l*.8; c+=vC.rgb*vec3(1.,.6,.25)*vF*.5;
  o=vec4(mix(c,HAZE,1.-exp(-distance(vW,uEye)*uFog*.8)),1);
}`;

const PUFF_VS = COMMON + glsl`
in vec3 aP; in vec4 iA; in vec4 iB; out vec3 vN,vW; out vec4 vC; // iA pos,scale iB color, kind (0 cloud, 1 tree)
void main(){ vec3 p=aP; vec3 w=iA.xyz;
  if(iB.a<.5){ w.x=mod(w.x+uTime*.22+90.,180.)-90.; p.y*=p.y<0.?.34:.86; } else { p.y*=1.25; }
  vW=w+p*iA.w; vN=normalize(aP*vec3(1,1.1,1)); vC=iB; gl_Position=uVP*vec4(vW,1); }`;
const PUFF_FS = COMMON + glsl`
in vec3 vN,vW; in vec4 vC; out vec4 o;
void main(){ vec3 n=normalize(vN); float l=clamp((dot(n,uSun)+.55)/1.55,0.,1.);
  vec3 c= vC.a<.5 ? mix(vec3(.93,.72,.56),vec3(1.,.975,.91),smoothstep(.08,.72,l)) : vC.rgb*(vec3(.45,.42,.5)+SUNC*l*.9);
  o=vec4(fog(c,distance(vW,uEye)*(vC.a<.5?.55:1.)),1); }`;

/* ---------- small maths ---------- */
const persp = (fov, asp, n, f) => { const t = 1 / Math.tan(fov / 2); return [t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]; };
const norm = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function look(e, t) { const z = norm([e[0] - t[0], e[1] - t[1], e[2] - t[2]]), x = norm(cross([0, 1, 0], z)), y = cross(z, x); return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1]; }
function mul(a, b) { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; }
function invert(m) {
  const o = [], b = []; const [a00, a01, a02, a03, a10, a11, a12, a13, a20, a21, a22, a23, a30, a31, a32, a33] = m;
  b[0] = a00 * a11 - a01 * a10; b[1] = a00 * a12 - a02 * a10; b[2] = a00 * a13 - a03 * a10; b[3] = a01 * a12 - a02 * a11; b[4] = a01 * a13 - a03 * a11; b[5] = a02 * a13 - a03 * a12;
  b[6] = a20 * a31 - a21 * a30; b[7] = a20 * a32 - a22 * a30; b[8] = a20 * a33 - a23 * a30; b[9] = a21 * a32 - a22 * a31; b[10] = a21 * a33 - a23 * a31; b[11] = a22 * a33 - a23 * a32;
  const d = 1 / (b[0] * b[11] - b[1] * b[10] + b[2] * b[9] + b[3] * b[8] - b[4] * b[7] + b[5] * b[6]);
  o[0] = (a11 * b[11] - a12 * b[10] + a13 * b[9]) * d; o[1] = (a02 * b[10] - a01 * b[11] - a03 * b[9]) * d; o[2] = (a31 * b[5] - a32 * b[4] + a33 * b[3]) * d; o[3] = (a22 * b[4] - a21 * b[5] - a23 * b[3]) * d;
  o[4] = (a12 * b[8] - a10 * b[11] - a13 * b[7]) * d; o[5] = (a00 * b[11] - a02 * b[8] + a03 * b[7]) * d; o[6] = (a32 * b[2] - a30 * b[5] - a33 * b[1]) * d; o[7] = (a20 * b[5] - a22 * b[2] + a23 * b[1]) * d;
  o[8] = (a10 * b[10] - a11 * b[8] + a13 * b[6]) * d; o[9] = (a01 * b[8] - a00 * b[10] - a03 * b[6]) * d; o[10] = (a30 * b[4] - a31 * b[2] + a33 * b[0]) * d; o[11] = (a21 * b[2] - a20 * b[4] - a23 * b[0]) * d;
  o[12] = (a11 * b[7] - a10 * b[9] - a12 * b[6]) * d; o[13] = (a00 * b[9] - a01 * b[7] + a02 * b[6]) * d; o[14] = (a31 * b[1] - a30 * b[3] - a32 * b[0]) * d; o[15] = (a20 * b[3] - a21 * b[1] + a22 * b[0]) * d;
  return o;
}

/* ---------- geometry ---------- */
function envelope() {
  const cols = GORES * 5, rows = 44, P = [], N = [], U = [], I = [];
  const at = (i, j) => {
    const v = j / rows, th = i / cols * Math.PI * 2, y = 1 - v * 2.35;
    const g = Math.abs(Math.sin(th * GORES / 2)); // puffy between the seams
    const r = width(v) * (1 + .045 * (Math.sqrt(g) - .6) * Math.min(1, width(v) * 1.6));
    return [Math.cos(th) * r, y * (y > 0 ? .94 : 1), Math.sin(th) * r];
  };
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const p = at(i, j), e = .4;
    const du = at(i + e, j).map((x, k) => x - at(i - e, j)[k]);
    const j0 = Math.max(.02, j - e), j1 = Math.min(rows, j + e);
    const dv = at(i, j1).map((x, k) => x - at(i, j0)[k]);
    let n = norm(cross(du, dv)); if (j === 0) n = [0, 1, 0];
    if (dot(n, [p[0], j < rows * .4 ? .3 : 0, p[2]]) < 0) n = n.map(x => -x);
    P.push(...p); N.push(...n); U.push(i / cols, j / rows);
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = j * (cols + 1) + i, b = a + cols + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
  return { P, N, U, I };
}
function parts() {
  const P = [], N = [], C = [], I = [];
  const quad = (a, b, c, d, n, col) => { const s = P.length / 3; P.push(...a, ...b, ...c, ...d); for (let i = 0; i < 4; i++) { N.push(...n); C.push(...col); } I.push(s, s + 1, s + 2, s, s + 2, s + 3); };
  const frustum = (y0, r0, y1, r1, seg, col, sq) => {
    for (let i = 0; i < seg; i++) {
      const o = sq ? Math.PI / 4 : 0, a = i / seg * Math.PI * 2 + o, b = (i + 1) / seg * Math.PI * 2 + o, m = (a + b) / 2;
      quad([Math.cos(a) * r0, y0, Math.sin(a) * r0], [Math.cos(b) * r0, y0, Math.sin(b) * r0], [Math.cos(b) * r1, y1, Math.sin(b) * r1], [Math.cos(a) * r1, y1, Math.sin(a) * r1], [Math.cos(m), 0, Math.sin(m)], col);
    }
  };
  const wicker = [.60, .36, .17, 1], rim = [.30, .14, .12, 1], rope = [.24, .13, .17, 1];
  frustum(-1.35, .168, -1.47, .20, 20, [.17, .09, .19, 1]);          // skirt
  frustum(-1.76, .235, -2.06, .205, 4, wicker, true);                // basket
  frustum(-1.72, .255, -1.79, .255, 4, rim, true);
  quad([-.17, -1.80, -.17], [.17, -1.80, -.17], [.17, -1.80, .17], [-.17, -1.80, .17], [0, 1, 0], [.22, .11, .09, 1]);
  quad([-.145, -2.06, -.145], [.145, -2.06, -.145], [.145, -2.06, .145], [-.145, -2.06, .145], [0, -1, 0], rim);
  for (let i = 0; i < 4; i++) for (const s of [-.12, .12]) {
    const a = i / 4 * Math.PI * 2 + Math.PI / 4, t = [Math.cos(a + s * 2) * .19, -1.44, Math.sin(a + s * 2) * .19], b = [Math.cos(a) * .24, -1.74, Math.sin(a) * .24], w = .008;
    quad([t[0] - w, t[1], t[2]], [t[0] + w, t[1], t[2]], [b[0] + w, b[1], b[2]], [b[0] - w, b[1], b[2]], [0, 0, 1], rope);
    quad([t[0], t[1], t[2] - w], [t[0], t[1], t[2] + w], [b[0], b[1], b[2] + w], [b[0], b[1], b[2] - w], [1, 0, 0], rope);
  }
  frustum(-1.62, .035, -1.70, .035, 8, [.45, .43, .46, 1]);          // burner
  frustum(-1.62, .032, -1.45, .06, 10, [1, .7, .2, 0]); frustum(-1.45, .06, -1.0, .004, 10, [1, .7, .2, 0]);
  return { P, N, C, I };
}
function ball(n) {
  const P = [], I = [], m = n * 2;
  for (let j = 0; j <= n; j++) for (let i = 0; i <= m; i++) { const a = j / n * Math.PI, b = i / m * Math.PI * 2; P.push(Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)); }
  for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) { const a = j * (m + 1) + i, b = a + m + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
  return { P, I };
}
const rnd = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

export class Sky {
  constructor(canvas, opts = {}) {
    this.canvas = canvas; this.single = !!opts.single; this.gauge = !!opts.gauge; this.paused = !!opts.paused;
    const gl = this.gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'low-power' });
    if (!gl) throw new Error('no-webgl2');
    this.bags = []; this.map = new Map(); this.t = 12; this.mouse = [0, 0]; this.cam = [0, 0]; this.spin = .5; this.spinV = 0; this.hover = null; this.dead = false;
    this.sun = norm([-.46, .50, .56]); this.frame = this.frame.bind(this);
    this.build();
    this.onLost = e => { e.preventDefault(); this.lost = true; };
    this.onBack = () => { this.lost = false; this.build(); this.bags.forEach(b => b.dirty = true); this.kick(); };
    canvas.addEventListener('webglcontextlost', this.onLost); canvas.addEventListener('webglcontextrestored', this.onBack);
    this.ro = new ResizeObserver(() => { this.size(); this.kick(); }); this.ro.observe(canvas);
    this.io = new IntersectionObserver(e => { this.seen = e[0].isIntersecting; if (this.seen) this.kick(); }); this.io.observe(canvas);
    this.onVis = () => this.kick(); document.addEventListener('visibilitychange', this.onVis);
    this.seen = true; this.size();
  }
  program(vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(x)); gl.attachShader(p, x); }
    ['aP', 'aN', 'aUV', 'aC', 'iA', 'iB'].forEach((n, i) => gl.bindAttribLocation(p, i, n));
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0;
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i).name; u[a.replace('[0]', '')] = gl.getUniformLocation(p, a); }
    return { p, u };
  }
  mesh(g, inst) {
    const gl = this.gl, vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const put = (d, loc, n) => { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.STATIC_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, 0, 0); };
    put(g.P, 0, g.dim || 3); if (g.N) put(g.N, 1, 3); if (g.U) put(g.U, 2, 2); if (g.C) put(g.C, 3, 4);
    if (inst) { gl.bindBuffer(gl.ARRAY_BUFFER, inst); for (const [l, o] of [[4, 0], [5, 16]]) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 32, o); gl.vertexAttribDivisor(l, 1); } }
    const wide = g.P.length / (g.dim || 3) > 65535;
    if (g.I) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, wide ? new Uint32Array(g.I) : new Uint16Array(g.I), gl.STATIC_DRAW); }
    gl.bindVertexArray(null); return { vao, n: g.I ? g.I.length : g.P.length / (g.dim || 3), type: wide ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, I: !!g.I };
  }
  build() {
    const gl = this.gl; gl.enable(gl.DEPTH_TEST);
    this.pSky = this.program(SKY_VS, SKY_FS); this.pBag = this.program(BAG_VS, BAG_FS); this.pPart = this.program(PART_VS, PART_FS);
    this.inst = gl.createBuffer(); this.data = new Float32Array(LAYERS * 8);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.inst); gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    this.mSky = this.mesh({ P: [-1, -1, 3, -1, -1, 3], dim: 2 }); this.mBag = this.mesh(envelope(), this.inst); this.mPart = this.mesh(parts(), this.inst);
    this.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex);
    const L = this.layers = this.single ? 1 : LAYERS;
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 9, gl.RGBA8, W, H, L);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(gl.TEXTURE_2D_ARRAY, an.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    if (this.single) return;
    this.pLand = this.program(LAND_VS, LAND_FS); this.pPuff = this.program(PUFF_VS, PUFF_FS);
    const g = { P: [], I: [], dim: 2 }, nx = 150, nz = 130;
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const z = 26 - Math.pow(j / nz, 1.5) * 235, x = (i / nx - .5) * (90 + (26 - z) * 1.75); g.P.push(x, z); }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; g.I.push(a, a + 1, b, b, a + 1, b + 1); }
    this.mLand = this.mesh(g);
    const r = rnd(41), puff = [];
    const banks = [[-58, 23, -70, 6], [-30, 29, -95, 7.5], [6, 21, -120, 8], [44, 27, -88, 7], [72, 20, -64, 5.5], [24, 34, -130, 8], [-78, 34, -120, 8]];
    for (const [x, y, z, s] of banks) for (let i = 0; i < 9; i++) { const t = i / 8 * 2 - 1; puff.push(x + t * s * 1.9, y + r() * s * .12, z + (r() - .5) * s, s * (1 - Math.abs(t) * .72) * (.55 + r() * .3), 0, 0, 0, 0); }
    const greens = [[.12, .30, .19], [.17, .36, .18], [.28, .38, .14], [.55, .32, .12]];
    const rv = z => -14 + Math.sin(z * .045) * 11 + Math.sin(z * .11 + 1) * 3.5;
    for (let i = 0; i < 520; i++) {
      const near = i < 300, z = near ? 6 - r() * 62 : -40 - r() * 70, side = r() < .45; let x = side ? rv(z) + (r() < .5 ? -1 : 1) * (3.6 + r() * 1.6) : (r() - .5) * (60 + (10 - z) * 1.5);
      if (Math.abs(x - rv(z)) < 3.4) x += 7; const c = greens[Math.floor(r() * 3.35)]; puff.push(x, .25 + (z < -50 ? 1 : 0) + (z < 10 ? Math.max(0, (10 - z) / 70) * .9 : 0), z, .32 + r() * .5, ...c, 1);
    }
    const pb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, pb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(puff), gl.STATIC_DRAW);
    this.mPuff = this.mesh(ball(12), pb); this.nPuff = puff.length / 8;
  }
  size() {
    const c = this.canvas, d = Math.min(devicePixelRatio || 1, this.single ? 2 : 1.75) * (this.q || 1), w = Math.max(2, Math.round(c.clientWidth * d)), h = Math.max(2, Math.round(c.clientHeight * d));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    this.asp = w / h; this.tall = this.asp < 1; this.bags.forEach(b => this.place(b)); this.kick();
  }
  // items: [{id, altitude 0..1, design, image, top}]
  set(items) {
    const keep = new Set(); items = items.slice(0, this.layers);
    const free = new Set(Array.from({ length: this.layers }, (_, i) => i)); this.bags.forEach(b => free.delete(b.layer));
    const next = [];
    for (const it of items) { keep.add(it.id); }
    this.bags = this.bags.filter(b => keep.has(b.id) || (free.add(b.layer), this.map.delete(b.id), false));
    for (const it of items) {
      let b = this.map.get(it.id);
      if (!b) { const layer = free.values().next().value; free.delete(layer); b = { id: it.id, layer, seed: hash(it.id), flame: 0, dirty: true, yaw: (hash(it.id) % 628) / 100, tilt: 0 }; this.map.set(it.id, b); this.place(Object.assign(b, { alt: it.altitude, top: it.top })); b.y = b.ty; b.x = b.tx; }
      const key = it.design.pattern + it.design.colors + (it.image ? it.image.src : ''); if (key !== b.key) { b.key = key; b.dirty = true; }
      Object.assign(b, { alt: it.altitude, top: it.top, design: it.design, image: it.image }); this.place(b); next.push(b);
    }
    this.bags = next; this.settle(); this.kick();
  }
  place(b) {
    if (this.single) { b.tx = 0; b.ty = this.gauge ? -2.05 + b.alt * 5.0 : .52; b.z = 0; b.s = 1; return; }
    const r = rnd(b.seed), u = r(), v = r(), w = r(), p = b.alt;
    if (this.tall) { b.z = -22 + v * 22; b.ty = 1.2 + p * 11 + w * 1.4 - (v > .6 ? 1.2 : 0); b.tx = (u * 2 - 1) * this.wide(b); b.s = 1.5 + r() * .35; }
    else { b.z = -26 + v * 28; b.ty = 2.6 + p * 17 + w * 1.8; const half = Math.min(1, this.asp / 1.75) * (17.5 - b.z * .42); b.tx = b.ty > 7.2 ? 1.5 + u * (half - 2) : -half + u * half * 2; b.s = 1.55 + r() * .45; }
    if (b.top) b.s *= 1.35;
  }
  // nudge balloons apart sideways so they do not hide each other
  settle() {
    if (this.single) return; const depth = b => 34 / (34 - b.z);
    const list = this.bags.slice().sort((a, b) => a.seed - b.seed); list.forEach(b => this.place(b));
    for (let n = 0; n < 40; n++) for (let i = 0; i < list.length; i++) for (let j = 0; j < i; j++) {
      const p = list[i], q = list[j], kp = depth(p), kq = depth(q), dx = p.tx * kp - q.tx * kq, dy = (p.ty - 11) * kp - (q.ty - 11) * kq;
      const nx = (p.s * kp + q.s * kq) * 1.0, ny = (p.s * kp + q.s * kq) * 1.9; if (Math.abs(dx) > nx || Math.abs(dy) > ny) continue;
      const push = (nx - Math.abs(dx)) * .22 * (dx < 0 ? -1 : 1); p.tx = this.keep(p, p.tx + push / kp); q.tx = this.keep(q, q.tx - push / kq);
    }
    this.bags.forEach(b => { if (!b.placed) { b.x = b.tx; b.placed = true; } });
  }
  wide(b) { return (5 - b.z * .155) * Math.max(1, this.asp / .52); }
  keep(b, x) { const half = this.tall ? this.wide(b) : Math.min(1, this.asp / 1.75) * (18.5 - b.z * .44), lo = !this.tall && b.ty > 7.2 ? 1.2 : -half; return Math.max(lo, Math.min(half, x)); }
  // a buy lights the burner, a sell lets some air out
  puff(id, up, amount = 1) { const b = this.map.get(id); if (!b) return; if (up) b.burn = .7 + Math.min(1.6, amount); else b.vent = .8; this.kick(); }
  pause(v) { this.paused = v; this.kick(); }
  kick() { if (!this.raf && !this.dead && this.seen !== false && !document.hidden) this.raf = requestAnimationFrame(this.frame); }
  upload(b) {
    const gl = this.gl; b.cv = paint(b.cv || document.createElement('canvas'), b.design, b.image);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, b.layer, W, H, 1, gl.RGBA, gl.UNSIGNED_BYTE, b.cv); b.dirty = false; this.mips = true;
  }
  frame(now) {
    this.raf = 0; if (this.dead || this.lost) return;
    if (this.last) this.judge(now - this.last); const dt = this.last ? Math.min(.05, (now - this.last) / 1000) : .016; this.last = now; const still = this.paused; if (!still) this.t += dt;
    const gl = this.gl, T = this.t;
    for (const b of this.bags) if (b.dirty) this.upload(b); if (this.mips) { gl.generateMipmap(gl.TEXTURE_2D_ARRAY); this.mips = false; }
    // camera
    this.cam[0] += (this.mouse[0] - this.cam[0]) * (still ? 1 : .045); this.cam[1] += (this.mouse[1] - this.cam[1]) * (still ? 1 : .045);
    let eye, at, fov;
    if (this.single) { eye = [0, .15, 6.9]; at = [0, 0, 0]; fov = .56; if (this.gauge) { eye = [0, 0, 15]; at = [0, 0, 0]; } else if (this.asp < .85) eye[2] = 6.9 * .85 / this.asp; }
    else if (this.tall) { eye = [this.cam[0] * 1.1, 11.5, 33]; at = [0, 13.2, -10]; fov = .82; }
    else { eye = [this.cam[0] * 2.2, 11.2 - this.cam[1] * 1.1, 34]; at = [this.cam[0] * .6, 11.6, -10]; fov = .66; }
    this.eye = eye; const V = look(eye, at), Pj = persp(fov, this.asp, .5, 420), VP = this.VP = mul(Pj, V);
    this.fov = fov;
    // balloons
    const D = this.data, sh = []; let n = 0;
    for (const b of this.bags) {
      const k = still ? 1 : 1 - Math.exp(-dt * 1.4); b.x += (b.tx - b.x) * k; b.y += (b.ty - b.y) * k;
      if (b.burn > 0) { b.burn -= dt; b.flame += (1 - b.flame) * .25; } else b.flame += (0 - b.flame) * (still ? 1 : .09);
      if (b.vent > 0) { b.vent -= dt; }
      const q = b.seed % 100 / 16; const bob = Math.sin(T * .42 + q) * .22, sway = Math.sin(T * .27 + q * 2) * .3;
      b.yaw += still ? 0 : dt * (b.vent > 0 ? .9 : .07);
      let yaw = b.yaw; if (this.single) { this.spin += this.spinV; this.spinV *= .94; if (!still && !this.held) this.spin += dt * .22; yaw = this.spin; }
      b.px = b.x + (this.single ? 0 : sway); b.py = b.y + (this.single ? bob * .18 : bob);
      const s = b.s * (b.id === this.hover ? 1.07 : 1); b.ss = (b.ss || s) + (s - (b.ss || s)) * .18;
      D.set([b.px, b.py, b.z, b.ss, yaw, b.layer, b.flame, Math.sin(T * .35 + q) * .028], n++ * 8);
      if (sh.length < 96) sh.push(b.px + (b.py) * .55 * .9, b.z - b.py * .62, b.s * (1.0 + b.py * .02), Math.max(.12, .5 - b.py * .018));
    }
    gl.viewport(0, 0, this.canvas.width, this.canvas.height); gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.inst); gl.bufferSubData(gl.ARRAY_BUFFER, 0, D);
    const use = pr => { gl.useProgram(pr.p); const u = pr.u; if (u.uVP) gl.uniformMatrix4fv(u.uVP, false, VP); if (u.uEye) gl.uniform3fv(u.uEye, eye); if (u.uSun) gl.uniform3fv(u.uSun, this.sun); if (u.uTime) gl.uniform1f(u.uTime, T); if (u.uFog) gl.uniform1f(u.uFog, this.single ? 0 : .0062); return u; };
    const draw = (m, inst) => { gl.bindVertexArray(m.vao); if (!m.I) gl.drawArrays(gl.TRIANGLES, 0, m.n); else if (inst == null) gl.drawElements(gl.TRIANGLES, m.n, m.type, 0); else if (inst) gl.drawElementsInstanced(gl.TRIANGLES, m.n, m.type, 0, inst); };
    if (!this.single) {
      const u = use(this.pLand); gl.uniform4fv(u.uShade, new Float32Array(96).map((_, i) => sh[i] || 0)); gl.uniform1i(u.uShadeN, Math.min(24, sh.length / 4)); draw(this.mLand);
      use(this.pPuff); draw(this.mPuff, this.nPuff);
    }
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex);
    use(this.pBag); draw(this.mBag, n); use(this.pPart); draw(this.mPart, n);
    const u = use(this.pSky); if (this.skyT !== T || 1) gl.uniformMatrix4fv(u.uInv, false, invert(VP)); gl.uniform1f(u.uPlain, this.single ? 1 : 0); draw(this.mSky);
    gl.bindVertexArray(null); this.onframe && this.onframe();
    const busy = still && this.bags.some(b => b.burn > 0 || b.flame > .02 || Math.abs(b.ss - b.s) > .01 && !this.hover) || Math.abs(this.spinV) > .0005;
    if (!still || busy) { if (this.slow) { this.last = 0; clearTimeout(this.wait); this.wait = setTimeout(() => this.kick(), 450); } else this.kick(); } else this.last = 0;
  }
  // slow machine? draw fewer pixels first, then fewer frames
  judge(ms) {
    if (ms > 1500 || (this.warm = (this.warm || 0) + 1) < 12) return; // ignore loading hiccups
    this.avg = this.avg ? this.avg * .9 + ms * .1 : ms; this.count = (this.count || 0) + 1; if (this.count < 24) return;
    if (this.avg > 38 && (this.q || 1) > .5) { this.q = (this.q || 1) > .75 ? .72 : .5; this.count = 0; this.avg = 0; this.size(); }
    else if (this.avg < 19 && this.count > 90 && this.q < 1 && !this.tried) { this.tried = true; this.q = 1; this.count = 0; this.avg = 0; this.size(); } // fast after all: full quality, once
    else if (this.avg > 90) this.slow = true;
  }
  // screen position (CSS pixels) of a balloon
  where(id) {
    const b = this.map.get(id); if (!b || !this.VP) return null; const m = this.VP, x = b.px, y = b.py - .15 * b.s, z = b.z, w = m[3] * x + m[7] * y + m[11] * z + m[15];
    const cw = this.canvas.clientWidth, ch = this.canvas.clientHeight;
    return { x: ((m[0] * x + m[4] * y + m[8] * z + m[12]) / w * .5 + .5) * cw, y: (.5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w * .5) * ch, r: b.s * 1.12 / (w * Math.tan(this.fov / 2)) * ch / 2, w };
  }
  pick(x, y) { let best = null; for (const b of this.bags) { const p = this.where(b.id); if (!p) continue; const dx = (x - p.x) / Math.max(p.r, 14), dy = (y - p.y) / Math.max(p.r * 1.35, 18); if (dx * dx + dy * dy < 1.05 && (!best || p.w < best.w)) best = { id: b.id, w: p.w }; } return best && best.id; }
  destroy() {
    this.dead = true; clearTimeout(this.wait); cancelAnimationFrame(this.raf); this.ro.disconnect(); this.io.disconnect(); document.removeEventListener('visibilitychange', this.onVis);
    this.canvas.removeEventListener('webglcontextlost', this.onLost); this.canvas.removeEventListener('webglcontextrestored', this.onBack);
    const e = this.gl.getExtension('WEBGL_lose_context'); e && e.loseContext();
  }
}
