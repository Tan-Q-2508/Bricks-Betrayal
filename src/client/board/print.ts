// Two more ways to draw the same island: printed like a comic, or painted. The scene goes into a texture first: flat colours, and in the fourth channel how much sun each spot gets
// (0.02 to 0.82 in shade to sun, 0.91 for things that glow, 1 for the sea and everything without light of its own). A second step prints or paints that onto the screen.
import * as T from 'three';
import { LOOK0, rnd, rr, seed } from './kit';
/** 0 as modelled, 1 comic, 2 painted. Shared by every material on the board. */
export const LOOK = { uLook: { value: 0 }, uSun: { value: 1 } }; Object.assign(LOOK0, LOOK);
T.ShaderChunk.lights_lambert_pars_fragment = 'uniform float uLook,uSun;\n' + T.ShaderChunk.lights_lambert_pars_fragment;
T.ShaderChunk.opaque_fragment += `
#if defined(LAMBERT)
if(uLook>.5){vec3 al=max(diffuseColor.rgb,vec3(.004));float s=clamp(dot(reflectedLight.directDiffuse/al,vec3(.3333))*uSun,0.,1.);
#ifdef OPAQUE
float em=dot(totalEmissiveRadiance,vec3(1.))/dot(al,vec3(1.)),g=step(1.05,em);s=uLook>1.5?mix(s,.52+.42*s,step(.02,em)):min(1.,s+min(.66,em*1.9));gl_FragColor=vec4(diffuseColor.rgb+totalEmissiveRadiance*mix(.35,.5,g),g>.5?.91:.02+.8*s);
#else
gl_FragColor.rgb=diffuseColor.rgb*(.66+.42*s)+totalEmissiveRadiance*.4;
#endif
}
#endif
`;

const HEAD = `precision highp float;precision highp sampler2D;
uniform sampler2D tC,tD,tS;uniform vec2 res,nf;uniform float u,t,night,dim;uniform mat4 ivp,vp;uniform vec3 eye,ink,dark,dotc,lite,rimA,rimB,key;varying vec2 v;
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float dep(vec2 q){return texture2D(tD,q).r;}
float lin(float d){return nf.x*nf.y/(nf.y-d*(nf.y-nf.x));}
vec3 wp(vec2 q,float d){vec4 p=ivp*vec4(q*2.-1.,d*2.-1.,1.);return p.xyz/p.w;}
vec3 sat(vec3 c,float k){return max(vec3(0.),mix(vec3(dot(c,vec3(.3,.59,.11))),c,k));}
/* storms and nights darken everything but what glows; lightning makes it all flare up */
vec3 mood(vec3 k,float a,vec3 nt){float g=step(.86,a)*step(a,.95);k=mix(k*mix(vec3(1.),nt,night),k,g*.85);return dim<1.?k*mix(mix(vec3(.36,.36,.66),vec3(1.),dim),vec3(1.),g*.6):min(vec3(1.),k*(1.+(dim-1.)*.5)+(dim-1.)*.12);}
`;
const COMIC = HEAD + `uniform float hit;uniform vec2 hp;
float dots(vec2 p,float pitch,float k){vec2 q=rot(.7854)*p/pitch,c=fract(q)-.5;float R=sqrt(clamp(k,0.,1.))*.72,a=.8/pitch;return smoothstep(R+a,R-a,length(c))*step(.012,k);}
float hatch(vec2 p,float pitch,float w){float n=vn(p/(pitch*7.))*1.1,x=dot(p,vec2(.8,.6))/pitch+n,d=abs(fract(x)-.5)*2.,b=smoothstep(.25,.5,vn(p/(pitch*vec2(3.,9.))+7.));float a=2./pitch;return smoothstep(w+a,w-a,d)*b;}
vec4 at(vec2 q){return textureLod(tC,q,0.);}
vec3 plate(vec4 c,vec2 p){vec3 k=c.rgb;if(c.a<.86){float s=clamp((c.a-.02)/.8,0.,1.);k=sat(k,1.45);
 vec3 li=min(vec3(1.),pow(k,vec3(.8))*lite*1.04),pale=k,da=mix(k,vec3(dot(k,vec3(.33))),.2)*mix(dark,vec3(.72,.7,1.),smoothstep(.5,.95,min(k.r,min(k.g,k.b)))*.75);float m=smoothstep(.76,.3,s);
 k=m>0.?mix(li,mix(da*1.35,dotc,.42),dots(p,5.*u,m*.62)):li;float f=smoothstep(.27,.2,s);if(f>0.)k=mix(k,mix(da*1.22,ink,hatch(p,5.2*u,.34)*.55),f);}
 else if(c.a<.95)k=min(vec3(1.),k*1.15);return k;}
/* ink on the far side of every step in depth: fine lines round small things, heavy ones round big things */
vec4 inkAt(vec2 q,float r1,float r2){float z=lin(dep(q)),n=0.,m=0.,nz=1e4;vec2 nd=vec2(0.);for(int i=0;i<8;i++){float a=float(i)*.7854+.39;vec2 d=vec2(cos(a),sin(a))/res;float y=lin(dep(q+d*r1)),g=z-y;n+=smoothstep(.1,.24,g);if(y<nz){nz=y;nd=d;}g=z-lin(dep(q+d*r2));m+=smoothstep(.75,1.25,g);}n=smoothstep(.4,2.2,n)*(1.-.62*smoothstep(4.2,6.6,n))*.9;m=smoothstep(.4,2.4,m);if(max(n,m)<=0.)return vec4(ink,0.);vec3 nc=at(q+nd*r1*1.5).rgb;return vec4(mix(mix(sat(nc,1.3)*vec3(.4,.24,.44),ink,.25),ink,m),max(n,m));}
void main(){vec2 p=v*res,cc=(v-.5)*vec2(res.x/res.y,1.);float far=smoothstep(.25,1.,length(cc));
 vec2 o=vec2(.92,-.38)*u*mix(.8,4.2,far*far)/res;vec4 c0=at(v);vec3 col=vec3(plate(at(v+o),p+o*res).r,plate(c0,p).g,plate(at(v-o),p-o*res).b);
 /* open water needs no ink: nothing but sea for a few points around, and no step in depth */
 vec2 e=3.2*u/res;float z0=lin(dep(v));if(textureLod(tC,v,4.).a<.9985||abs(lin(dep(v+e))-z0)>.4||abs(lin(dep(v-e))-z0)>.4){
 vec2 w=(vec2(vn(p/(u*11.)),vn(p/(u*11.)+31.))-.5)*1.3*u/res;float wt=.7+.6*vn(p/(u*26.)+3.);
 vec4 I=inkAt(v+w,.78*u*wt,1.7*u*wt);vec3 lc=I.rgb;float l=I.a;
 vec4 a=at(v+w+vec2(.8*u,0.)/res),b=at(v+w-vec2(.8*u,0.)/res),g=at(v+w+vec2(0.,.8*u)/res),h=at(v+w-vec2(0.,.8*u)/res);float ce=length(a.rgb-b.rgb)+length(g.rgb-h.rgb),wet=max(max(a.a,b.a),max(g.a,h.a)),dry=min(min(a.a,b.a),min(g.a,h.a));
 l=max(l,smoothstep(.2,.42,ce)*step(wet,.86)*.62);if(dry<=.86){float cw=0.;for(int i=0;i<8;i++){float q=float(i)*.7854;cw+=step(.95,at(v+w+vec2(cos(q),sin(q))*1.75*u*wt/res).a)*.125;}l=max(l,smoothstep(.02,.3,cw)*smoothstep(1.,.62,cw));}
 col=mix(col,mix(ink,lc,smoothstep(0.,.5,I.a)),l);}
 float gr=vn(p/(u*.9))*.5+vn(p/(u*2.7))*.5;col*=.955+.09*gr;
 if(hit>0.){vec2 d=(v-hp)*vec2(res.x/res.y,1.);float r=length(d),n=vn(d/max(r,.001)*17.+floor(t*12.)*3.7);
  if(hit>.95){float L=dot(col,vec3(.3,.59,.11));vec3 k=mix(ink,vec3(1.,.89,.25),step(.42,L));k=mix(k,vec3(1.),step(.72,L));col=mix(k,dotc,smoothstep(.36,.4,r)*step(.42,L)*.0);}
  col=mix(col,hit>.95?vec3(1.):ink,smoothstep(.6,.66,n)*smoothstep(.2+.3*(1.-hit),.62,r)*min(1.,hit*1.3));}
 gl_FragColor=vec4(mood(col,c0.a,vec3(.5,.5,.86)),1.);}`;
const PAINT = HEAD + `uniform sampler2D tT,tX;uniform float span;
vec4 pic(vec2 q){return textureLod(tC,q,0.);}
/* the colour under the middle of the stroke that covers this place */
vec4 dab(sampler2D m,vec3 P,float k,float an,vec2 sh,out vec4 st){mat2 R=rot(an);vec2 q=R*(P.xz+vec2(P.y*.22,-P.y*.7))*k+sh;st=texture2D(m,q);vec2 d=(st.rg-.5)*.125/k;d=d*R;vec4 c=vp*vec4(P+vec3(d.x,0.,d.y),1.);return pic(clamp(c.xy/c.w*.5+.5,vec2(.002),vec2(.998)));}
vec3 lit(vec4 c,float s,vec3 N){vec3 k=c.rgb;if(c.a>.86&&c.a<.95)return min(vec3(1.),k*1.45+.12);k=sat(k,1.2);k*=1.-.13*smoothstep(.72,1.,min(k.r,min(k.g,k.b)));float L=smoothstep(.36,.46,s),H=smoothstep(.8,.9,s);vec3 da=k*mix(dark,vec3(.5,.45,.88),smoothstep(.45,.9,min(k.r,min(k.g,k.b)))*.8)+dark*.06,mi=k*key,hi=min(vec3(1.),k*lite+.03);k=mix(mix(da,mi,L),hi,H*.7);
 k+=rimA*max(0.,dot(N,vec3(-.86,.1,-.3)))*.55;k+=rimB*max(0.,dot(N,vec3(.86,.1,-.2)))*.42;return k;}
void main(){vec2 q=v;vec4 c0=pic(q);float d=dep(q);vec3 P=wp(q,d);bool wet=c0.a>.95&&P.y<.3;vec4 s1,s2;vec3 k;
 if(wet){vec2 W=P.xz+(texture2D(tT,P.xz*.13).rg-.5)*vec2(.34,.2);vec4 c1=dab(tS,vec3(W.x,P.y,W.y),.024,.05,vec2(.13),s1),c2=dab(tT,vec3(W.x,P.y,W.y),.046,-.06,vec2(.57,.31),s2);
  vec2 U=P.xz/(2.*span)+.5;float x=(U.x<0.||U.x>1.||U.y<0.||U.y>1.)?20.:texture2D(tX,U).r,L=length(P.xz);if(c1.a<.95||c1.r+c1.g+c1.b<.25)c1=c0;if(c2.a<.95||c2.r+c2.g+c2.b<.25)c2=c0;k=mix(c1.rgb,c2.rgb,step(.5,s2.b)*.6);
  float up=clamp(.5-P.z/(span*1.5),0.,1.),deep=smoothstep(1.5,7.,x);k=mix(k,mix(key*vec3(.62,.2,.62),vec3(.12,.05,.42),1.-up),deep*(.1+.5*up*up));
  k*=.9+.2*s1.b;k=mix(k,k*vec3(1.22,.86,1.1),(s2.b-.5)*.7*deep);k*=.95+.1*s2.a;
  /* the low sun on the water: thin dashes, close together in the middle of its path */
  float pc=P.x+span*.33+P.z*.2,wd=span*(.05+.075*(1.-up)),pa=exp(-pc*pc/(wd*wd));vec2 G=W*vec2(.085,.15);vec4 s3=texture2D(tT,G+vec2(.21,.4));vec2 o=(s3.rg-.5)*2.;float r=fract(s3.b*7.31),dash=smoothstep(.17,.09,abs(o.y))*smoothstep(.85,.35,abs(o.x));
  float n=vn(P.xz*vec2(.3,.8)+t*.25),on=step(1.-(.92*pa+.035+.06*step(.6,n)),r)*smoothstep(1.3,2.6,x)*(1.-smoothstep(span*1.1,span*2.,L));vec3 g=mix(rimA,mix(vec3(1.,.55,.36),lite,smoothstep(.55,.95,pa)),smoothstep(.25,.7,pa));g=mix(g,rimB,step(.62,fract(r*5.7))*step(pa,.2));k=mix(k,g,on*dash*(.45+.55*max(pa,.25)));k+=key*vec3(.34,.07,.16)*pa*deep*.6;}
 else{P.xz+=(texture2D(tT,P.xz*.21).rg-.5)*.1;vec3 N=normalize(cross(wp(q+vec2(0.,1.5/res.y),dep(q+vec2(0.,1.5/res.y)))-P,wp(q+vec2(1.5/res.x,0.),dep(q+vec2(1.5/res.x,0.)))-P));if(dot(N,eye-P)<0.)N=-N;
  vec2 ax=vec2(P.x/3.4641-P.z/6.,P.z/3.);vec3 cu=vec3(ax.x,-ax.x-ax.y,ax.y),rc=floor(cu+.5),df=abs(rc-cu);if(df.x>df.y&&df.x>df.z)rc.x=-rc.y-rc.z;else if(df.y<=df.z)rc.z=-rc.x-rc.y;
  vec4 c1=dab(tS,P,.052,(h1(rc.xz+3.)-.5)*2.6,vec2(.13),s1);float e1=distance(c1.rgb,c0.rgb)+abs(c1.a-c0.a)*.55;vec4 c=mix(c1,c0,smoothstep(.1,.2,e1));
  float s=clamp((c0.a-.02)/.8,0.,1.);s+=(s1.b-.5)*.16*step(.12,s)*step(s,.8);k=lit(vec4(c.rgb,c0.a),s,N);float m=mix(1.,.45,smoothstep(.1,.2,e1));k*=1.+(s1.b-.5)*.3*m;k=mix(k,k.gbr,(s1.b-.5)*.12*m);k*=1.+(s1.a-.5)*.13*m;
  float z=lin(d),r=1.5*u,ed=0.;for(int i=0;i<6;i++){float a=float(i)*.5236+.26;ed+=smoothstep(.45,1.1,lin(dep(q+vec2(cos(a),sin(a))*r/res))-z);}
  k=mix(k,mix(rimA,mix(rimB,vec3(1.),.25),smoothstep(-.25,.25,N.x)),smoothstep(.4,2.6,ed)*step(c0.a,.95)*.85);}
 vec3 g=textureLod(tC,v,4.5).rgb*.5+textureLod(tC,v,6.).rgb*.5;k+=max(vec3(0.),g-.34)*.26*key;
 vec2 cc=(v-.5)*vec2(res.x/res.y,1.);k*=1.-.42*smoothstep(.42,1.1,length(cc));k*=.97+.06*vn(v*res/u);gl_FragColor=vec4(mood(k,c0.a,vec3(.6,.64,.98)),1.);}`;
/** Smooths the last jagged edges. */
const SMOOTH = `precision highp float;uniform sampler2D tC;uniform vec2 res;varying vec2 v;float lu(vec3 c){return dot(c,vec3(.299,.587,.114));}
void main(){vec2 e=1./res;vec3 m=texture2D(tC,v).rgb;float a=lu(texture2D(tC,v+vec2(-1.,-1.)*e).rgb),b=lu(texture2D(tC,v+vec2(1.,-1.)*e).rgb),c=lu(texture2D(tC,v+vec2(-1.,1.)*e).rgb),d=lu(texture2D(tC,v+e).rgb),M=lu(m),lo=min(M,min(min(a,b),min(c,d))),hi=max(M,max(max(a,b),max(c,d)));vec2 r=vec2(-((a+b)-(c+d)),(a+c)-(b+d));float k=max((a+b+c+d)*.03125,.0078125),q=1./(min(abs(r.x),abs(r.y))+k);r=clamp(r*q,-8.,8.)*e;
 vec3 A=.5*(texture2D(tC,v+r*(1./3.-.5)).rgb+texture2D(tC,v+r*(2./3.-.5)).rgb),B=A*.5+.25*(texture2D(tC,v-r*.5).rgb+texture2D(tC,v+r*.5).rgb);float l=lu(B);gl_FragColor=vec4(l<lo||l>hi?A:B,1.);}`;
/** Brush strokes laid over each other, on a square that repeats without a seam. Every point remembers where the middle of its stroke is, the stroke's own number, and the bristles. */
function strokes(ren: T.WebGLRenderer, n: number, f: number, count: number, sd: number) {
  seed(sd); const a: number[] = [], b: number[] = []; for (let i = 0; i < count; i++) { const x = rnd() * n, y = rnd() * n, an = (rnd() + rnd() - 1) * 0.55, L = rr(38, 62) * f, w = rr(9, 17) * f, id = Math.floor(rnd() * 255) / 255, own = rnd(), R = L + w; for (const p of [x - n, x, x + n]) for (const q of [y - n, y, y + n]) if (p > -R && p < n + R && q > -R && q < n + R) { a.push(p, q, an, L); b.push(w, id, own, f); } }
  const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('a', new T.InstancedBufferAttribute(new Float32Array(a), 4)); g.setAttribute('b', new T.InstancedBufferAttribute(new Float32Array(b), 4)); g.instanceCount = a.length / 4;
  const m = new T.ShaderMaterial({ uniforms: { n: { value: n } }, depthTest: false, depthWrite: false, toneMapped: false, blending: T.NoBlending, vertexShader: 'attribute vec4 a,b;uniform float n;varying vec2 q,o;flat out vec4 A,B;void main(){float c=cos(a.z),s=sin(a.z);q=position.xy*vec2(a.w,b.x+2.*b.w);o=vec2(q.x*c-q.y*s,q.x*s+q.y*c);A=a;B=b;gl_Position=vec4((a.xy+o)/n*2.-1.,0.,1.);}',
    fragmentShader: `precision highp float;varying vec2 q,o;flat in vec4 A,B;float h(float i,float k){return fract(sin(i*12.9898+B.z*78.233+k*37.719)*43758.5453);}
void main(){float m=q.y+sin(q.x*.05/B.w+B.y*255.)*2.*B.w,f=(m/B.x+1.)*19.5;if(f<0.||f>=39.)discard;float wf=f/4.4,wi=floor(wf),wt=smoothstep(0.,1.,fract(wf)),fi=floor(f),k=mix(h(wi,1.),h(wi+1.,1.),wt)*.94+mix(h(fi,2.),h(fi+1.,2.),fract(f))*.06,e=A.w*(.72+.28*k);if(q.x<-e*.94||q.x>e)discard;
gl_FragColor=vec4(.5-o/(128.*B.w),B.y,clamp(.25+.6*k+.15*sin(m*2.1/B.w)-max(0.,q.x/e)*.25,0.,1.));}` });
  const rt = new T.WebGLRenderTarget(n, n, { depthBuffer: false, minFilter: T.NearestFilter, magFilter: T.NearestFilter, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping }), sc = new T.Scene(), q = new T.Mesh(g, m), was = ren.getRenderTarget(); q.frustumCulled = false; sc.add(q); ren.setRenderTarget(rt); ren.clear(); ren.render(sc, new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)); ren.setRenderTarget(was); g.dispose(); m.dispose(); return rt;
}
export interface Pal { ink: string; dark: string; dotc: string; lite: string; key: string; rimA: string; rimB: string }
const V = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', SIZE = new T.Vector2();
export class Print {
  private rt: T.WebGLRenderTarget | null = null; private out: T.WebGLRenderTarget | null = null; private brush: T.WebGLRenderTarget[] = []; private sc = new T.Scene(); private cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); private quad: T.Mesh; private mats: T.ShaderMaterial[]; private fx: T.ShaderMaterial; u: Record<string, { value: any }>;
  constructor() {
    const c = (x: string) => ({ value: new T.Color().setStyle(x, T.LinearSRGBColorSpace) }), n = (x: any = null) => ({ value: x }), shader = (uniforms: any, fragmentShader: string) => new T.ShaderMaterial({ uniforms, vertexShader: V, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false });
    this.u = { tC: n(), tD: n(), tS: n(), tT: n(), tX: n(), span: n(40), res: n(new T.Vector2()), nf: n(new T.Vector2()), u: n(1), t: n(0), night: n(0), dim: n(1), hit: n(0), hp: n(new T.Vector2()), ivp: n(new T.Matrix4()), vp: n(new T.Matrix4()), eye: n(new T.Vector3()), ink: c('#120a2e'), dark: c('#5a49b8'), dotc: c('#ff2f8e'), lite: c('#fff6dc'), key: c('#ffd0a8'), rimA: c('#ff3fa4'), rimB: c('#35d6ff') };
    this.mats = [COMIC, PAINT].map((f) => shader(this.u, f)); this.fx = shader({ tC: n(), res: this.u.res }, SMOOTH); this.quad = new T.Mesh(new T.PlaneGeometry(2, 2), this.mats[0]); this.quad.frustumCulled = false; this.sc.add(this.quad);
  }
  paint(p: Partial<Pal>) { for (const [k, x] of Object.entries(p)) this.u[k]?.value.setStyle(x, T.LinearSRGBColorSpace); }
  /** Gives its memory back. Everything is made again when it is next needed, also after the graphics chip lost it. */
  free() { for (const x of [this.rt, this.out, ...this.brush]) x?.dispose(); this.rt = this.out = null; this.brush = []; }
  private step(ren: T.WebGLRenderer, m: T.ShaderMaterial, to: T.WebGLRenderTarget | null) { this.quad.material = m; ren.setRenderTarget(to); ren.render(this.sc, this.cam); }
  /** `dim` is how bright it is right now compared with a normal moment: under 1 in a storm, over 1 in a flash of lightning. */
  draw(ren: T.WebGLRenderer, scene: T.Scene, cam: T.PerspectiveCamera, skin: number, dpr: number, t: number, night: number, dim: number, sun: T.DirectionalLight) {
    const { x: w, y: h } = ren.getDrawingBufferSize(SIZE), u = this.u; if (!this.rt || this.rt.width !== w || this.rt.height !== h) {
      this.rt?.dispose(); this.out?.dispose(); this.out = new T.WebGLRenderTarget(w, h, { depthBuffer: false }); this.rt = new T.WebGLRenderTarget(w, h, { depthTexture: new T.DepthTexture(w, h, T.UnsignedIntType), generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }); this.rt.texture.colorSpace = T.SRGBColorSpace; (this.rt as any).isXRRenderTarget = true; // keeps screen colours, so nothing dark gets lost
    }
    if (skin === 2 && !this.brush.length) this.brush = [strokes(ren, 2048, 2, 2600, 21), strokes(ren, 1024, 1, 2600, 5)];
    u.tC.value = this.rt.texture; u.tD.value = this.rt.depthTexture; u.tS.value = this.brush[0]?.texture ?? null; u.tT.value = this.brush[1]?.texture ?? null; u.res.value.set(w, h); u.nf.value.set(cam.near, cam.far); u.u.value = dpr; u.t.value = Math.floor(t * 12) / 12; u.night.value = night; u.dim.value = dim; cam.updateMatrixWorld(); u.vp.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); u.ivp.value.copy(u.vp.value).invert(); u.eye.value.copy(cam.position);
    LOOK.uSun.value = Math.PI / Math.max(0.01, (sun.intensity * (sun.color.r + sun.color.g + sun.color.b)) / 3); const tm = ren.toneMapping; ren.toneMapping = T.NoToneMapping; cam.layers.set(0); ren.setRenderTarget(this.rt); ren.clear(); ren.render(scene, cam);
    this.step(ren, this.mats[skin - 1], this.out); this.fx.uniforms.tC.value = this.out!.texture; this.step(ren, this.fx, null);
    const bg = scene.background, fog = scene.fog; scene.background = null; cam.layers.set(1); ren.render(scene, cam); scene.background = bg; scene.fog = fog; cam.layers.set(0); cam.layers.enable(1); ren.toneMapping = tm; ren.clearDepth();
  }
}
