// The dice in each look: ivory cubes, printed ones with ink edges, or painted ones.
import * as T from 'three';
import { SEE, canvas, rr, seed } from './kit';

const PIPS: Record<number, [number, number][]> = { 1: [[1, 1]], 2: [[0, 0], [2, 2]], 3: [[0, 0], [1, 1], [2, 2]], 4: [[0, 0], [2, 0], [0, 2], [2, 2]], 5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]], 6: [[0, 0], [0, 1], [0, 2], [2, 0], [2, 1], [2, 2]] };
const face = (n: number, skin: number) => canvas(`d${n}/${skin}`, 192, 192, (g) => {
  g.fillStyle = ['#fbf4e4', '#fffdf2', '#ffe9d2'][skin]; g.fillRect(0, 0, 192, 192); const disc = (x: number, y: number, r: number, c: string) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  if (skin === 2) { seed(n + 60); for (let i = 0; i < 46; i++) { g.globalAlpha = 0.5; g.fillStyle = ['#fff6e6', '#ffd9c0', '#ffc9b8'][i % 3]; g.fillRect(rr(-30, 90), rr(0, 192), rr(70, 150), rr(3, 12)); } g.globalAlpha = 1; }
  for (const [x, y] of PIPS[n]) { const X = 50 + x * 46, Y = 50 + y * 46, r = n === 1 ? 26 : 19; if (!skin) { disc(X, Y, r - 1, '#7d1f0e'); disc(X + 1.5, Y + 3, r - 4, '#e2442a'); } else if (skin === 1) { disc(X, Y, r + 1, '#0d0620'); if (n === 1) disc(X, Y, r - 6, '#ff2f6e'); } else { disc(X, Y, r + 2, n === 1 ? '#ff2f7a' : '#2a0f5e'); } }
});
const VERT = 'varying vec3 n;varying vec2 v;void main(){v=uv;n=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', SUN = 'dot(normalize(n),normalize(vec3(-.5,.8,.33)))';
const INK = `uniform sampler2D map;uniform vec3 dark,dotc;uniform float u;varying vec3 n;varying vec2 v;void main(){vec3 k=pow(texture2D(map,v).rgb,vec3(.4545)),da=k*mix(dark,vec3(.8,.76,1.),.62);float s=${SUN};vec2 p=mat2(.7071,-.7071,.7071,.7071)*gl_FragCoord.xy/(5.*u);float q=smoothstep(.8,.05,s),r=.72*sqrt(q)-length(fract(p)-.5);k=mix(k,mix(da,dotc*k,.3*q),smoothstep(-.09,.09,r)*step(.02,q));gl_FragColor=vec4(k,1.);}`;
const OIL = `uniform sampler2D map,tS;uniform vec3 dark,lite,key,rimA,rimB;varying vec3 n;varying vec2 v;void main(){vec4 t=texture2D(tS,v*.11+.31);vec3 k=pow(texture2D(map,v+(t.rg-.5)*.05).rgb,vec3(.4545));vec3 N=normalize(n);float s=${SUN}+(t.b-.5)*.16;k*=mix(mix(mix(dark,vec3(.74,.64,.98),.7),mix(key,vec3(1.),.4),smoothstep(.12,.24,s)),lite,smoothstep(.62,.72,s));k*=.94+.12*t.a;k+=rimA*max(0.,-N.x-.2)*.3+rimB*max(0.,N.x-.2)*.34;gl_FragColor=vec4(k,1.);}`;
const ORDER = [1, 6, 3, 4, 2, 5], made = new Map<number, { faces: T.Material[]; edge: T.Material | null; wide: number; shadow: () => T.Material }>();
/** Materials for the six faces (in the order of a box), the ink around it, and the shadow it throws. `u` holds the colours of the realm. */
export function diceSkin(skin: number, u: Record<string, { value: any }>) {
  let d = made.get(skin); if (d) return d;
  const blob = canvas('blob' + skin, 64, 64, (g) => { if (skin === 1) { g.fillStyle = 'rgba(13,6,32,.72)'; g.beginPath(); g.arc(32, 32, 24, 0, 7); g.fill(); return; } const c = skin ? '26,8,54' : '2,20,24', r = g.createRadialGradient(32, 32, 4, 32, 32, 31); r.addColorStop(0, `rgba(${c},.75)`); r.addColorStop(skin ? 0.7 : 0.55, `rgba(${c},${skin ? 0.6 : 0.42})`); r.addColorStop(skin ? 0.82 : 1, `rgba(${c},0)`); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
  const one = (n: number): T.Material => (skin ? new T.ShaderMaterial({ uniforms: { ...u, map: { value: face(n, skin) } }, vertexShader: VERT, fragmentShader: skin === 1 ? INK : OIL, toneMapped: false }) : new T.MeshStandardMaterial({ roughness: 0.32, map: face(n, 0) }));
  d = { faces: ORDER.map(one), edge: skin ? new T.MeshBasicMaterial({ color: skin === 1 ? '#0d0620' : '#2a1160', side: T.BackSide, toneMapped: false }) : null, wide: skin === 1 ? 1.1 : 1.05, shadow: () => new T.MeshBasicMaterial({ ...SEE, map: blob, depthWrite: false }) }; made.set(skin, d); return d;
}
