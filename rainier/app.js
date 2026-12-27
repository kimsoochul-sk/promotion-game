import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {LineSegments2} from 'three/addons/lines/LineSegments2.js';
import {LineSegmentsGeometry} from 'three/addons/lines/LineSegmentsGeometry.js';
import {LineMaterial} from 'three/addons/lines/LineMaterial.js';
import {SIZE,GRID,CELL,sampler,lonlat,sun,sunVec,lit,parkTime,network,measure} from './geo.js';

const $=i=>document.getElementById(i),store={get:k=>{try{return localStorage.getItem(k)}catch{}},set:(k,v)=>{try{localStorage.setItem(k,v)}catch{}}};
const LO=matchMedia('(pointer:coarse)').matches||(navigator.hardwareConcurrency||8)<=4,calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
const fail=m=>{$('load').hidden=false;$('lt').textContent=m;$('lp').hidden=true};

// ---- load -------------------------------------------------------------------------------------
const TOTAL=3.9e6;let got=0;
async function grab(f){
  const r=await fetch('data/'+f);if(!r.ok)throw new Error(f+' '+r.status);
  const parts=[],rd=r.body.getReader();for(;;){const{done,value}=await rd.read();if(done)break;parts.push(value);got+=value.length;$('lp').value=Math.min(.98,got/TOTAL)}
  return new Blob(parts,{type:f.endsWith('webp')?'image/webp':f.endsWith('jpg')?'image/jpeg':'application/json'});
}
const bitmap=b=>createImageBitmap(b,{colorSpaceConversion:'none',premultiplyAlpha:'none'});

const HIKES=[
 ['Skyline Trail loop, Paradise',[[14526,20816],[14941,18864],[15900,20300],[14526,20816]]],
 ['Mount Fremont Lookout, Sunrise',[[21382,6406],[18812,4322]],1],
 ['Burroughs Mountain, Sunrise',[[21382,6406],[17750,7560]],1],
 ['Comet Falls',[[10870,21706],[11096,19789]],1],
 ['Pinnacle Peak Trail',[[14851,22791],[14557,24160]],1],
 ['Spray Park, Mowich Lake',[[4598,4465],[7571,4400]],1],
 ['Summerland, Fryingpan Creek',[[23700,9500],[19680,12400]],1],
 ['Wonderland Trail, full circuit',[[8693,24951],[5300,17800],[5000,8500],[4611,4067],[12840,6750],[20100,6880],[19500,14500],[17000,22700],[8693,24951]]]];

async function main(){
const[hb,ab,tb,pb]=await Promise.all(['height.webp','albedo.jpg','trails.json','places.json'].map(grab));
const T=JSON.parse(await tb.text()),PL=JSON.parse(await pb.text());
const H=new Float32Array(GRID*GRID);
{const b=await bitmap(hb),c=new OffscreenCanvas(GRID,GRID).getContext('2d',{willReadFrequently:true});c.drawImage(b,0,0);const d=c.getImageData(0,0,GRID,GRID).data;for(let i=0;i<H.length;i++)H[i]=(d[i*4]*256+d[i*4+1])/2}
const elev=sampler(H),net=network(T);let TOP=0,LOW=9e9;for(const v of H){if(v>TOP)TOP=v;if(v<LOW)LOW=v}
for(const h of HIKES)if(h[0].startsWith('Summerland')){const p=PL.find(q=>q[0]==='Summer Land');h[1][1]=[p[2],p[3]]}else if(h[0].startsWith('Spray')){const p=PL.find(q=>q[0]==='Spray Park');h[1][1]=[p[2],p[3]]}

// ---- scene ------------------------------------------------------------------------------------
const R=new THREE.WebGLRenderer({canvas:$('view'),antialias:true});R.setPixelRatio(Math.min(devicePixelRatio,LO?1.5:2));R.autoClear=true;
const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(38,1,.1,250),C=SIZE/2000;
const W3=(x,y,z=elev(x,y))=>new THREE.Vector3(x/1000-C,z/1000,y/1000-C);
const ht=new THREE.DataTexture(H,GRID,GRID,THREE.RedFormat,THREE.FloatType);if(R.extensions.has('OES_texture_float_linear'))ht.minFilter=ht.magFilter=THREE.LinearFilter;ht.needsUpdate=true;
const nd=new Uint8Array(GRID*GRID*4);
for(let j=0;j<GRID;j++)for(let i=0;i<GRID;i++){const k=j*GRID+i,l=i?k-1:k,r=i<GRID-1?k+1:k,u=j?k-GRID:k,d=j<GRID-1?k+GRID:k,gx=(H[r]-H[l])/((r-l)*CELL),gy=(H[d]-H[u])/((d-u)/GRID*CELL),n=Math.sqrt(1+gx*gx+gy*gy);
  nd[k*4]=(-gx/n*.5+.5)*255+.5;nd[k*4+1]=(-gy/n*.5+.5)*255+.5;nd[k*4+2]=Math.acos(1/n)/Math.PI*2*255+.5;nd[k*4+3]=255}
const mip=t=>{t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;t.anisotropy=Math.min(8,R.capabilities.getMaxAnisotropy());t.flipY=false;t.needsUpdate=true;return t};
const nt=mip(new THREE.DataTexture(nd,GRID,GRID)),at=mip(new THREE.Texture(await bitmap(ab)));

const SR=LO?1024:2048,rt=(n,o)=>new THREE.WebGLRenderTarget(n,n,{depthBuffer:false,generateMipmaps:false,...o}),shadow=rt(SR),hours=rt(1024);
const pass=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{h:{value:ht},sun:{value:new THREE.Vector3},gain:{value:1}},
 vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
 fragmentShader:`precision highp float;precision highp sampler2D;varying vec2 u;uniform sampler2D h;uniform vec3 sun;uniform float gain;
 void main(){float r=1.;if(sun.y<=0.)r=0.;else{float l=max(length(sun.xz),1e-5),tn=sun.y/l;vec2 d=sun.xz/l/${SIZE.toFixed(1)};float z0=texture2D(h,u).r+3.,s=16.;
  for(int i=0;i<150;i++){vec2 p=u+d*s;float z=z0+tn*s;if(z>4393.||p.x<0.||p.y<0.||p.x>1.||p.y>1.)break;r=min(r,.5+(z-texture2D(h,p).r)/(s*.0093));if(r<=0.)break;s=s*1.03+${CELL.toFixed(1)};}}
  gl_FragColor=vec4(vec3(clamp(r,0.,1.)*gain),1.);}`});
const qs=new THREE.Scene,quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),pass),qc=new THREE.Camera;quad.frustumCulled=false;qs.add(quad);

const AIR=`uniform vec3 sun;vec3 hor(){float e=sun.y;vec3 n=vec3(.035,.05,.085),w=vec3(.95,.52,.3),d=vec3(.6,.75,.88);return mix(mix(n,w,smoothstep(-.16,.03,e)),d,smoothstep(.0,.3,e));}
 vec3 zen(){float e=sun.y;return mix(vec3(.012,.02,.05),vec3(.13,.32,.62),smoothstep(-.14,.25,e));}
 vec3 tone(vec3 c){c=max(c,0.);c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);return pow(clamp(c,0.,1.),vec3(1./2.2));}`;
const U={sun:{value:new THREE.Vector3},alb:{value:at},nor:{value:nt},sh:{value:shadow.texture},hr:{value:hours.texture},mode:{value:0},len:{value:16}};
const ground=new THREE.ShaderMaterial({uniforms:U,vertexShader:'varying vec3 w;void main(){w=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
 fragmentShader:`precision highp float;varying vec3 w;uniform sampler2D alb,nor,sh,hr;uniform float mode,len;${AIR}
 vec3 slope(float d,vec3 g){if(d<27.)return g;if(d<30.)return vec3(.93,.72,.06);if(d<35.)return vec3(.93,.33,.03);if(d<45.)return vec3(.7,.03,.03);return vec3(.2,.06,.42);}
 vec3 heat(float t){return t<.5?mix(vec3(.015,.03,.12),vec3(.03,.2,.42),t*2.):t<.8?mix(vec3(.03,.2,.42),vec3(.75,.3,.12),(t-.5)/.3):mix(vec3(.75,.3,.12),vec3(1.,.85,.3),(t-.8)*5.);}
 void main(){vec2 u=(w.xz+${C.toFixed(1)})/${(2*C).toFixed(1)};vec4 t=texture2D(nor,u);vec3 n;n.xz=t.rg*2.-1.;n.y=sqrt(max(.02,1.-dot(n.xz,n.xz)));n=normalize(n);
  vec3 a=texture2D(alb,u).rgb;a*=a;float day=smoothstep(-.1,.12,sun.y),s=texture2D(sh,u).r*smoothstep(-.01,.03,sun.y);
  vec3 sc=mix(vec3(1.,.42,.14),vec3(1.,.95,.87),smoothstep(0.,.42,sun.y))*mix(2.1,3.1,smoothstep(0.,.4,sun.y));
  vec3 sky=mix(vec3(.05,.07,.13),mix(vec3(.5,.5,.62),vec3(.52,.68,.9),smoothstep(0.,.3,sun.y)),day)*(.55+.45*n.y);
  vec3 c;if(mode<.5){a=mix(vec3(dot(a,vec3(.3,.6,.1))),a,1.25);c=a*(sc*s*max(dot(n,sun),0.)*1.25+sky*.8)*1.1;}
  else{float f=.45+.75*max(dot(n,normalize(vec3(-.5,.75,-.45))),0.),g=dot(a,vec3(.3,.6,.1));vec3 k=mode<1.5?slope(t.b*90.,vec3(.16+g*.7)):heat(clamp(texture2D(hr,u).r*15.94/len,0.,1.));c=k*f;}
  float dist=length(w-cameraPosition),fog=1.-exp(-dist*(mode<.5?.0045:.002));c=mix(c,hor()*.75,fog);
  gl_FragColor=vec4(tone(c),1.);}`});
const world=new THREE.Group;scene.add(world);
{const st=LO?4:2,n=GRID/st,B=8,m=n/B,ix=[];
 for(let j=0;j<m;j++)for(let i=0;i<m;i++){const a=j*(m+1)+i,b=a+m+1;ix.push(a,b,a+1,a+1,b,b+1)}
 const index=new THREE.BufferAttribute(new Uint32Array(ix),1),at2=i=>Math.min(GRID-1,i*st);
 for(let q=0;q<B;q++)for(let p=0;p<B;p++){const v=new Float32Array((m+1)**2*3);let o=0;
  for(let j=0;j<=m;j++)for(let i=0;i<=m;i++){const x=at2(p*m+i),y=at2(q*m+j);v[o++]=(x+.5)*CELL/1000-C;v[o++]=H[y*GRID+x]/1000;v[o++]=(y+.5)*CELL/1000-C}
  const g=new THREE.BufferGeometry;g.setAttribute('position',new THREE.BufferAttribute(v,3));g.setIndex(index);g.computeBoundingSphere();world.add(new THREE.Mesh(g,ground))}
 // cut faces, so the model reads as a block
 const E=GRID-1,ring=[];for(let i=0;i<E;i+=st)ring.push([i,0]);for(let i=0;i<E;i+=st)ring.push([E,i]);for(let i=E;i>0;i-=st)ring.push([i,E]);for(let i=E;i>0;i-=st)ring.push([0,i]);ring.push(ring[0]);
 const v=[],id=[];ring.forEach(([x,y],i)=>{const X=(x+.5)*CELL/1000-C,Z=(y+.5)*CELL/1000-C;v.push(X,H[y*GRID+x]/1000,Z,X,.2,Z);if(i){const a=i*2-2;id.push(a,a+1,a+2,a+2,a+1,a+3)}});
 const g=new THREE.BufferGeometry;g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));g.setIndex(id);
 world.add(new THREE.Mesh(g,new THREE.ShaderMaterial({side:THREE.DoubleSide,uniforms:U,vertexShader:ground.vertexShader,fragmentShader:`precision highp float;varying vec3 w;${AIR}void main(){float b=sin(w.y*15.+sin(w.x*.9+w.z*.7)*1.5)*.5+.5;vec3 c=mix(vec3(.055,.045,.04),vec3(.085,.07,.06),b)*(.35+1.1*smoothstep(-.1,.3,sun.y));gl_FragColor=vec4(tone(mix(c,hor()*.75,1.-exp(-length(w-cameraPosition)*.0045))),1.);}`})))}
const sky=new THREE.Mesh(new THREE.SphereGeometry(100,32,24),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,depthTest:false,uniforms:U,vertexShader:'varying vec3 w;void main(){w=position;gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);}',
 fragmentShader:`precision highp float;varying vec3 w;${AIR}void main(){vec3 d=normalize(w);vec3 c=mix(hor(),zen(),pow(clamp(d.y,0.,1.),.55));c=mix(c,hor()*.62,smoothstep(0.,-.5,d.y));float k=max(dot(d,sun),0.);c+=vec3(1.,.7,.4)*(pow(k,900.)*3.+pow(k,14.)*.16)*smoothstep(-.06,.02,sun.y);gl_FragColor=vec4(tone(c*.85),1.);}`}));sky.renderOrder=-1;sky.frustumCulled=false;scene.add(sky);

function lineMat(o){const m=new LineMaterial(o);m.onBeforeCompile=s=>{s.vertexShader=s.vertexShader.replace('#include <logdepthbuf_vertex>','gl_Position.z-=1.2e-4*gl_Position.w;\n#include <logdepthbuf_vertex>')};return m}
function lines(m,order){const o=new LineSegments2(new LineSegmentsGeometry,m);o.frustumCulled=false;o.renderOrder=order;o.visible=false;scene.add(o);return o}
const setLine=(o,a)=>{o.geometry.dispose();o.geometry=new LineSegmentsGeometry;o.visible=a.length>0;if(a.length)o.geometry.setPositions(a)};
const put=(a,x,y)=>a.push(x/1000-C,elev(x,y)/1000+.012,y/1000-C);
{const a=[];for(const[,...c]of T.edges){let x=c[0],y=c[1];for(let i=2;i<c.length;i+=2)if(i===c.length-2||Math.hypot(c[i]-x,c[i+1]-y)>18){put(a,x,y);x=c[i];y=c[i+1];put(a,x,y)}}setLine(lines(lineMat({color:0xffffff,linewidth:1.6,transparent:true,opacity:.7}),1),a)}
const ghost=lines(lineMat({color:0xff6a2b,linewidth:3,transparent:true,opacity:.3,depthTest:false}),2),casing=lines(lineMat({color:0x2a0d00,linewidth:7,depthWrite:false}),3),route=lines(lineMat({color:0xff6a2b,linewidth:4.2}),4);
const dot=new THREE.Mesh(new THREE.SphereGeometry(1,20,14),new THREE.MeshBasicMaterial({color:0xffffff,depthTest:false}));dot.renderOrder=5;dot.visible=false;scene.add(dot);

// ---- camera -----------------------------------------------------------------------------------
const ctl=new OrbitControls(cam,$('view'));Object.assign(ctl,{enableDamping:!calm,dampingFactor:.12,screenSpacePanning:false,minDistance:.5,maxDistance:62,maxPolarAngle:1.5,zoomToCursor:true});
let dirty=true,sunDirty=true,fly=null;const draw=()=>{dirty=true};ctl.addEventListener('change',draw);ctl.addEventListener('start',()=>{fly=null});
let vw,vh,box;
function size(){vw=innerWidth;vh=innerHeight;const p=$('panel').getBoundingClientRect(),wide=p.top<60;if(!wide)vh=Math.round(p.top);$('view').style.height=vh+'px'; // on phones the view stops where the panel starts
  box=wide?{l:p.right,t:56,r:vw,b:vh}:{l:0,t:56,r:vw,b:p.top};
  R.setSize(vw,vh,false);cam.aspect=vw/vh;cam.setViewOffset(vw,vh,-(box.l+box.r-vw)/2,-(box.t+box.b-vh)/2,vw,vh);cam.updateProjectionMatrix();draw();chart()}
function goTo(pos,tgt){if(calm||!vw){cam.position.copy(pos);ctl.target.copy(tgt);ctl.update();draw();return}fly={a:cam.position.clone(),b:pos,c:ctl.target.clone(),d:tgt,t:performance.now()};draw()}
const fit=r=>r/Math.tan(cam.fov*Math.PI/360)*vh/Math.min(box.b-box.t,box.r-box.l);
function frame(l){let a=1e9,b=1e9,c=-1e9,d=-1e9;for(const[x,y]of l){a=Math.min(a,x);b=Math.min(b,y);c=Math.max(c,x);d=Math.max(d,y)}
  const t=W3((a+c)/2,(b+d)/2),r=Math.max(1.1,Math.hypot(c-a,d-b)/2000),D=Math.min(58,fit(r)*.95);
  // look from outside the mountain towards the summit
  let v=t.clone().sub(W3(12496,13445)).setY(0);if(v.length()<2)v.set(.25,0,1);v.normalize();goTo(t.clone().add(new THREE.Vector3(v.x*D*.78,D*.62,v.z*D*.78)),t)}

// ---- sun --------------------------------------------------------------------------------------
const inPark=()=>{const p=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles'}).format(Date.now());return p.slice(5)>'08-15'?(+p.slice(0,4)+1)+'-08-15':p.slice(0,4)+'-08-15'};
let date=inPark(),mins=1080,mode=0,t0=0,hoursFor='',hq=[],dayUp=0,dayDown=0;
const clock=m=>{m=Math.round(m);const h=Math.floor(m/60)%24;return`${h%12||12}:${String(m%60).padStart(2,'0')} ${h<12?'AM':'PM'}`};
const FACE=['north','north-east','east','south-east','south','south-west','west','north-west'],face=a=>FACE[Math.round(a/(Math.PI/4))%8];
function setSun(){t0=parkTime(date,0);const s=sun(t0+mins*6e4);U.sun.value.fromArray(sunVec(t0+mins*6e4));sunDirty=true;
  dayUp=dayDown=0;for(let m=0;m<1440;m++){const u=sun(t0+m*6e4).el>-.0145;if(u&&!dayUp)dayUp=m;if(u)dayDown=m}
  $('clock').textContent=clock(mins);$('time').value=mins;$('date').value=date;$('time').setAttribute('aria-valuetext',clock(mins));
  $('rise').textContent=`Sunrise ${clock(dayUp)}, sunset ${clock(dayDown)}. `+(s.el>0?`Sun ${Math.max(1,Math.round(s.el*57.3))}° up in the ${face(s.az)}.`:'The sun is down.');
  U.len.value=Math.max(1,Math.round((dayDown-dayUp)/60));if(mode===2){queueHours();key()}shade();draw()}
function blit(target){R.setRenderTarget(target);R.render(qs,qc);R.setRenderTarget(null)}
function queueHours(){if(hoursFor===date)return;hoursFor=date;hq=[];for(let m=Math.floor(dayUp/15)*15;m<=dayDown;m+=15){const v=sunVec(t0+m*6e4);if(v[1]>0)hq.push(v)}
  R.setRenderTarget(hours);R.setClearColor(0,1);R.clear();R.setRenderTarget(null)}
function hourStep(){pass.uniforms.gain.value=4/255;pass.blending=THREE.CustomBlending;pass.blendSrc=pass.blendDst=THREE.OneFactor;pass.blendEquation=THREE.AddEquation;R.autoClear=false;
  for(let i=0;i<(LO?1:3)&&hq.length;i++){pass.uniforms.sun.value.fromArray(hq.pop());blit(hours)}
  R.autoClear=true;pass.blending=THREE.NoBlending;pass.uniforms.gain.value=1;pass.uniforms.sun.value.copy(U.sun.value);dirty=true}
pass.blending=THREE.NoBlending;

// ---- hike -------------------------------------------------------------------------------------
let metric=store.get('rainier-units')==='km',pts=[],line=[],M=null,sunny=[],pin=null;
const dist=d=>metric?`${(d/1000).toFixed(1)} km`:`${(d/1609.344).toFixed(1)} mi`,ele=z=>metric?`${Math.round(z).toLocaleString('en-US')} m`:`${Math.round(z*3.28084).toLocaleString('en-US')} ft`;
const dur=h=>{const m=Math.round(h*12)*5;return h>16?`${Math.round(h)} h`:`${Math.floor(m/60)} h ${m%60} m`};
$('hike').innerHTML='<option value="">Your own route</option>'+HIKES.map((h,i)=>`<option value="${i}">${h[0]}</option>`).join('');
function plan(move){line=[];for(let i=1;i<pts.length;i++){const p=net.path(pts[i-1],pts[i]);if(p)line.push(...(line.length?p.slice(1):p))}
  const xy=line.map(i=>net.P[i]);M=line.length>1?measure(xy,elev):null;const a=[];
  if(M)for(let i=1;i<M.s.length;i++){put(a,M.s[i-1].x,M.s[i-1].y);put(a,M.s[i].x,M.s[i].y)}
  for(const o of[ghost,casing,route])setLine(o,a);
  $('s1').textContent=M?dist(M.dist):'–';$('s2').textContent=M?ele(M.up):'–';$('s3').textContent=M?dur(M.hours):'–';
  $('undo').disabled=$('clear').disabled=!pts.length;$('back').disabled=$('save').disabled=!M;
  const p=pts.length===1&&net.P[pts[0]];dot.visible=!!p;if(p)dot.position.copy(W3(...p));
  shade();if(move&&M)frame(xy);draw()}
let st=0;function shade(){clearTimeout(st);st=setTimeout(()=>{sunny=[];if(M){const v=sunVec(t0+mins*6e4),k=Math.max(1,Math.ceil(M.s.length/300));for(let i=0;i<M.s.length;i+=k){const b=lit(elev,M.s[i].x,M.s[i].y,v,TOP);for(let j=i;j<i+k&&j<M.s.length;j++)sunny[j]=b}
    const n=sunny.filter(Boolean).length/sunny.length;$('lit').textContent=v[1]<=0?'The whole route is in the dark at this hour.':`${Math.round(n*100)}% of the route is in direct sun at ${clock(mins)}, shown in orange.`}
  else $('lit').textContent='';chart()},30)}
const add=n=>{$('hike').value='';if(pts.at(-1)===n)return;if(pts.length&&!net.path(pts.at(-1),n)){$('hint').textContent='That trail does not connect to your route. Clear the route to start there.';return}
  $('hint').textContent=pts.length?'Tap further along to extend the route.':'Start set. Now tap where you want to go.';pts.push(n);plan()};
const pick=i=>{const h=HIKES[i];pts=h[1].map(p=>net.near(...p).i);if(h[2])pts.push(...pts.slice(0,-1).reverse());$('hike').value=i;$('hint').textContent='Or tap any trail to extend this route. Clear it to draw your own.';pin=null;plan(true)};
$('hike').onchange=e=>e.target.value===''?$('clear').click():pick(+e.target.value);
$('undo').onclick=()=>{$('hike').value='';pts.pop();plan()};$('clear').onclick=()=>{$('hike').value='';pts=[];$('hint').textContent='Tap any trail to start, then tap further along to extend.';plan()};
$('back').onclick=()=>{$('hike').value='';pts.push(...pts.slice(0,-1).reverse());plan()};
const units=()=>{$('units').textContent=metric?'Use miles':'Use km';$('top').textContent=metric?'4,392 m':'14,410 ft'};
$('units').onclick=()=>{metric=!metric;store.set('rainier-units',metric?'km':'mi');units();pin=null;plan()};
let cx=null;
function chart(){const S=$('prof'),w=S.clientWidth,h=S.clientHeight;cx=null;if(!M||!w){S.innerHTML='';return}
  let a=1e9,b=0;for(const z of M.z){a=Math.min(a,z);b=Math.max(b,z)}const pad=Math.max(20,(150-(b-a))/2);const y0=20,y1=h-22,X=d=>d/M.dist*w,Y=z=>y1-(z-a+pad*.6)/(b-a+pad*1.2)*(y1-y0),on=[],off=[],k=Math.max(1,Math.floor(M.s.length/w));
  let top='';for(let i=k;i<M.s.length;i+=k){const x0=X(M.s[i-k].d),x1=X(M.s[i].d);(sunny[i]?on:off).push(`M${x0.toFixed(1)} ${y1}V${Y(M.z[i-k]).toFixed(1)}L${x1.toFixed(1)} ${Y(M.z[i]).toFixed(1)}V${y1}`);top+=(top?'L':'M')+x1.toFixed(1)+' '+Y(M.z[i]).toFixed(1)}
  const st=[1,2,5,10,20,50].map(q=>q*(metric?1000:1609.344)).find(q=>M.dist/q<=6)||5e4;let tk='';for(let d=st;d<M.dist&&X(d)<w-62;d+=st)tk+=`<text x="${X(d)}" y="${h-5}" text-anchor="middle">${Math.round(d/(metric?1000:1609.344))}</text>`;
  S.innerHTML=`<path d="${on.join('')}" style="fill:#ff8a4d"/><path d="${off.join('')}" style="fill:light-dark(#8b9794,#56625f)"/><path d="${top}" style="fill:none;stroke:var(--ink);stroke-width:1.5"/><text x="0" y="12">High ${ele(b)}</text><text x="${w}" y="12" text-anchor="end">Low ${ele(a)}</text><text x="0" y="${h-5}">0</text>${tk}<text x="${w}" y="${h-5}" text-anchor="end">${dist(M.dist)}</text><line id="cur" y1="${y0}" y2="${y1}" style="stroke:var(--ink);stroke-width:2" visibility="hidden"/>`;cx=X}
$('prof').onpointermove=e=>{if(!M||!cx)return;const r=$('prof').getBoundingClientRect(),i=Math.max(0,Math.min(M.s.length-1,Math.round((e.clientX-r.left)/r.width*M.dist/20))),s=M.s[i],c=$('cur');c.setAttribute('x1',cx(s.d));c.setAttribute('x2',cx(s.d));c.setAttribute('visibility','visible');
  dot.visible=true;dot.position.copy(W3(s.x,s.y));pin={x:s.x,y:s.y,h:[`${dist(s.d)}, ${ele(s.z)}`,sunny[i]?'In sun':'In shade']};draw()};
$('prof').onpointerleave=()=>{$('cur')?.setAttribute('visibility','hidden');dot.visible=pts.length===1;if(dot.visible)dot.position.copy(W3(...net.P[pts[0]]));pin=null;draw()};

// ---- tapping the ground -----------------------------------------------------------------------
const ray=new THREE.Raycaster;
function hit(px,py){ray.setFromCamera(new THREE.Vector2(px/vw*2-1,1-py/vh*2),cam);const o=ray.ray.origin,d=ray.ray.direction,g=t=>{const x=(o.x+d.x*t+C)*1000,y=(o.z+d.z*t+C)*1000;return x<0||y<0||x>SIZE||y>SIZE?null:[x,y,o.y+d.y*t-elev(x,y)/1000]};
  for(let t=.1,p=.1;t<120;){const q=g(t);if(q&&q[2]<0){let a=p,b=t;for(let i=0;i<16;i++){const m=(a+b)/2,v=g(m);if(v&&v[2]<0)b=m;else a=m}const v=g(b);return v&&{x:v[0],y:v[1],t:b}}p=t;t+=q?Math.max(.012,q[2]*.35):.1}return null}
function inspect(x,y){const e=60,gx=(elev(x+e/2,y)-elev(x-e/2,y))/e,gy=(elev(x,y+e/2)-elev(x,y-e/2))/e,s=Math.atan(Math.hypot(gx,gy))*57.3,[lo,la]=lonlat(x,y);let n=0,a=null,b=0;
  for(let m=dayUp;m<=dayDown;m+=10)if(lit(elev,x,y,sunVec(t0+m*6e4),TOP)){n+=10;a??=m;b=m}
  return[`${ele(elev(x,y))}, ${Math.round(s)}° slope`+(s>4?` facing ${face((Math.atan2(-gx,gy)+2*Math.PI)%(2*Math.PI))}`:''),a===null?'No direct sun this day':`About ${(n/60).toFixed(1)} h of sun, ${clock(a)} to ${clock(b)}`,`${la.toFixed(5)}, ${lo.toFixed(5)}`]}
let dn=null;const V=$('view');V.addEventListener('pointerdown',e=>{dn=dn||!e.isPrimary?null:[e.clientX,e.clientY]});V.addEventListener('pointercancel',()=>{dn=null});
V.addEventListener('pointerup',e=>{const d=dn;dn=null;if(!d||e.button||Math.hypot(e.clientX-d[0],e.clientY-d[1])>6)return;const p=hit(e.clientX,e.clientY);if(!p){pin=null;return draw()}
  const reach=Math.max(20,p.t*1000*2*Math.tan(cam.fov*Math.PI/360)/vh*(LO?20:13)),n=net.near(p.x,p.y);if(n.d<reach){pin=null;add(n.i)}else pin={x:p.x,y:p.y,h:inspect(p.x,p.y)};draw()});
V.addEventListener('keydown',e=>{const k=e.key,o=cam.position.clone().sub(ctl.target),s=new THREE.Spherical().setFromVector3(o);if(k==='ArrowLeft')s.theta-=.12;else if(k==='ArrowRight')s.theta+=.12;else if(k==='ArrowUp')s.phi-=.08;else if(k==='ArrowDown')s.phi+=.08;else if(k==='+'||k==='=')s.radius*=.85;else if(k==='-')s.radius*=1.18;else return;
  e.preventDefault();fly=null;s.phi=Math.max(.05,Math.min(1.5,s.phi));s.radius=Math.max(.5,Math.min(62,s.radius));cam.position.setFromSpherical(s).add(ctl.target);ctl.update();draw()});

// ---- labels -----------------------------------------------------------------------------------
const L=PL.map(p=>{const s=document.createElement('span');s.className=p[1];s.textContent=p[0].replace(' Saddle','');s.hidden=true;$('labels').append(s);return{s,r:p[4],v:W3(p[2],p[3]).add(new THREE.Vector3(0,.04,0)),w:0}}),pe=document.createElement('span');pe.className='pin';pe.hidden=true;$('labels').append(pe);
const q=new THREE.Vector3;
const seen=v=>{const o=cam.position,n=60;for(let i=1;i<n;i++){const f=i/n,x=(v.x+(o.x-v.x)*f*f+C)*1000,y=(v.z+(o.z-v.z)*f*f+C)*1000,z=v.y+(o.y-v.y)*f*f;if(z>TOP/1000||x<0||y<0||x>SIZE||y>SIZE)return true;if(elev(x,y)/1000>z+.02)return false}return true};
function label(){const used=[],max=vw<760?9:26,free=(a,b,c,d)=>used.every(u=>a>u[2]||c<u[0]||b>u[3]||d<u[1]);let n=0;
  if(pin){q.copy(W3(pin.x,pin.y)).project(cam);const x=(q.x+1)*vw/2,y=(1-q.y)*vh/2;pe.hidden=q.z>1;pe.replaceChildren(...pin.h.map(t=>{const d=document.createElement('div');d.textContent=t;return d}));const w=pe.offsetWidth,h=pe.offsetHeight,X=Math.max(box.l+8,Math.min(box.r-w-8,x-w/2)),Y=Math.max(64,y-h-14);pe.style.transform=`translate(${X}px,${Y}px)`;used.push([X,Y,X+w,Y+h])}else pe.hidden=true;
  for(const l of L){let ok=false;const d=l.v.distanceTo(cam.position);if(n<max&&(l.r<30||d<7)){q.copy(l.v).project(cam);const x=(q.x+1)*vw/2,y=(1-q.y)*vh/2;l.w||=l.s.textContent.length*7.6+10;const a=x-l.w/2,b=y-24;
    if(q.z<1&&a>box.l+4&&a+l.w<box.r-4&&b>box.t+4&&y<box.b-4&&free(a-6,b-4,a+l.w+6,y+4)&&seen(l.v)){ok=true;n++;used.push([a,b,a+l.w,y]);l.s.style.transform=`translate(${x.toFixed(1)}px,${b.toFixed(1)}px) translateX(-50%)`}}
    if(l.s.hidden===ok)l.s.hidden=!ok}}

// ---- colour key -------------------------------------------------------------------------------
const KEY=['',`<ul><li><i style="background:#f6dc45"></i>27–30°</li><li><i style="background:#f59b2f"></i>30–35°</li><li><i style="background:#d9302b"></i>35–45°</li><li><i style="background:#7d46b0"></i>Over 45°</li></ul><p class="dim">In snow, most slab avalanches start on slopes of 30 to 45 degrees.</p>`,
 `<ul><li><i style="background:linear-gradient(90deg,#203060,#307cae 50%,#e0956a 80%,#ffee9a)"></i><span style="display:flex;justify-content:space-between"><span>None</span><span id="k1"></span><span id="k2"></span></span></li></ul><p class="dim">Hours of direct sun on the date set above, with every ridge's shadow counted.</p>`];
const key=()=>{const h=U.len.value;$('k1').textContent=(h/2).toFixed(h%2?1:0)+' h';$('k2').textContent=h+' h, all day'};
const setMode=m=>{mode=U.mode.value=m;for(const b of $('mode').children)b.setAttribute('aria-pressed',+b.dataset.m===m);$('key').innerHTML=KEY[m];if(m===2){queueHours();key()}draw()};
$('mode').onclick=e=>{const b=e.target.closest('button');if(b)setMode(+b.dataset.m)};
$('time').oninput=e=>{mins=+e.target.value;setSun()};$('date').onchange=e=>{if(/^\d{4}-\d\d-\d\d$/.test(e.target.value)){date=e.target.value;setSun()}else e.target.value=date};

// ---- files ------------------------------------------------------------------------------------
const hosted=!!window.claude?.use;let dl=null;
if(hosted){$('save').hidden=$('stl').hidden=true;$('save').textContent='Save route';window.claude.use('downloads').then(d=>{dl=d;if(d)$('save').hidden=$('stl').hidden=false;else $('stl').closest('section').hidden=true})}
async function save(filename,data,b){const t=b.textContent;try{if(hosted)await dl.save({filename,data});else{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data]));a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),6e4)}}catch(e){if(e.code!=='declined'){b.textContent='Could not save, try again';setTimeout(()=>{b.textContent=t},3000)}}}
$('save').onclick=e=>{const c=M.s.map(s=>[...lonlat(s.x,s.y).map(v=>+v.toFixed(6)),+s.z.toFixed(1)]),name=$('hike').value===''?'Mount Rainier route':HIKES[$('hike').value][0];
  if(hosted)save('rainier-route.json',JSON.stringify({type:'Feature',properties:{name},geometry:{type:'LineString',coordinates:c}}),e.target); // GeoJSON: the host does not allow .gpx
  else save('rainier-route.gpx',`<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Mount Rainier in 3D" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>${name}</name><trkseg>\n${c.map(p=>`<trkpt lat="${p[1]}" lon="${p[0]}"><ele>${p[2]}</ele></trkpt>`).join('\n')}\n</trkseg></trk></gpx>`,e.target)};
function solid(n=360){ // watertight binary STL in mm: top surface, four walls, and a base fanned from its centre
  const k=150/SIZE,m=n-1,tri=[],f=(i,j)=>[i/m*150,150-j/m*150,(elev(i/m*SIZE,j/m*SIZE)-LOW)*k+3],P=[];for(let j=0;j<n;j++)for(let i=0;i<n;i++)P.push(f(i,j));
  for(let j=0;j<m;j++)for(let i=0;i<m;i++){const a=P[j*n+i],b=P[j*n+i+1],c=P[j*n+n+i],d=P[j*n+n+i+1];tri.push(a,c,b,b,c,d)}
  const ring=[];for(let i=0;i<m;i++)ring.push(P[i*n]);for(let i=0;i<m;i++)ring.push(P[m*n+i]);for(let i=m;i>0;i--)ring.push(P[i*n+m]);for(let i=m;i>0;i--)ring.push(P[i]);
  const g=p=>[p[0],p[1],0];ring.forEach((a,i)=>{const b=ring[(i+1)%ring.length];tri.push(a,g(a),b,b,g(a),g(b),g(b),g(a),[75,75,0])});
  const N=tri.length/3,B=new ArrayBuffer(84+N*50),v=new DataView(B);v.setUint32(80,N,true);for(let i=0,o=84;i<N;i++,o+=50){const[a,b,c]=[tri[i*3],tri[i*3+1],tri[i*3+2]],u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],w=[c[0]-a[0],c[1]-a[1],c[2]-a[2]],q=[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]],l=Math.hypot(...q)||1;[...q.map(x=>x/l),...a,...b,...c].forEach((x,j)=>v.setFloat32(o+j*4,x,true))}return B}
$('stl').onclick=e=>save('mount-rainier.stl',solid(),e.target);

// ---- run --------------------------------------------------------------------------------------
function tick(now){requestAnimationFrame(tick);
  if(fly){const u=Math.min(1,(now-fly.t)/1300),k=u<.5?4*u**3:1-(2-2*u)**3/2;cam.position.lerpVectors(fly.a,fly.b,k);ctl.target.lerpVectors(fly.c,fly.d,k);if(u===1)fly=null;dirty=true}
  ctl.update();const g=elev((cam.position.x+C)*1000,(cam.position.z+C)*1000)/1000+.06;if(Math.abs(cam.position.x)<C&&Math.abs(cam.position.z)<C&&cam.position.y<g){cam.position.y=g;dirty=true}
  if(hq.length)hourStep();
  if(!dirty)return;dirty=false;
  if(sunDirty){sunDirty=false;pass.uniforms.sun.value.copy(U.sun.value);blit(shadow)}
  if(dot.visible)dot.scale.setScalar(dot.position.distanceTo(cam.position)*.007);
  cam.updateMatrixWorld();R.render(scene,cam);label()}
function start(s){units();size();addEventListener('resize',size);
  if(s?.pts){date=s.date;mins=s.mins;pts=s.pts;setSun();setMode(s.mode);plan();cam.position.fromArray(s.cam);ctl.target.fromArray(s.tgt);if(s.hike)$('hike').value=s.hike}
  else{setSun();setMode(0);pick(0);fly=null;const r=Math.min(50,fit(6.9));ctl.target.set(.1,1.7,.9);cam.position.set(r*.3,1.7+r*.27,r*.91);ctl.update()}
  $('load').hidden=true;requestAnimationFrame(tick);document.documentElement.dataset.ready=1}
const hot=window.claude?.hot;hot?.snapshot?.(()=>({date,mins,mode,pts,hike:$('hike').value,cam:cam.position.toArray(),tgt:ctl.target.toArray()}));
hot?.ready?hot.ready(start):start(hot?.data);
Object.assign(window,{__rainier:{solid,cam,ctl,get M(){return M},get busy(){return hq.length||fly||dirty}}});
}
main().catch(e=>{console.error(e);fail(/webgl/i.test(e.message)?'This model needs 3D graphics (WebGL), which this browser has turned off.':'The mountain did not load. Check your connection and reload the page.')});
