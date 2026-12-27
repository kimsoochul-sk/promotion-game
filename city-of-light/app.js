import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';

// Scene units are metres: x across town (east-ish), y up, z downtown. The origin is the Empire State Building.
const $=i=>document.getElementById(i),LINK='https://kimsoochul-sk.github.io/promotion-game/city-of-light/',V=(x,y,z)=>new T.Vector3(x,y,z);
const PHONE=matchMedia('(pointer:coarse)').matches,calm=matchMedia('(prefers-reduced-motion:reduce)').matches,hosted=!!window.claude?.use,NEAR=5,FAR=30000,AXIS=.5009; // the avenues run 28.7 degrees east of north
const HOME=[V(1000,520,7900),V(-330,215,1500),25];
const NOTES={'One World Trade Center':'Its glass walls let most of the laser through, so it looks hollow.','432 Park Avenue':'Caught half-built. It now stands 426 m tall.','Chrysler Building':'The laser missed most of its thin spire. The real tip is 319 m.','4 World Trade Center':'Newly finished when the plane flew over.'};

let R;try{R=new T.WebGLRenderer({canvas:$('view'),powerPreference:'high-performance'})}catch{$('say').style.display='block';$('say').textContent='This page needs 3D graphics (WebGL), which this browser has turned off.';throw new Error('no webgl')}
const scene=new T.Scene,cam=new T.PerspectiveCamera(HOME[2],1,NEAR,FAR),ctl=new OrbitControls(cam,$('view'));scene.background=new T.Color(0x04050b);
Object.assign(ctl,{enableDamping:!calm,dampingFactor:.1,screenSpacePanning:false,minDistance:90,maxDistance:14000,maxPolarAngle:1.54,zoomToCursor:true});
let dirty=true,anim=null,loaded=0,cut=0,mode=0,sel=-1;const draw=()=>{dirty=true};

// ---- points -----------------------------------------------------------------------------------
const U={px:{value:1},sweep:{value:-9000},den:{value:1},mode:{value:0},any:{value:0},sh:{value:null},sunUp:{value:1}};
const DX=8,DW=512,DH=1664,OX=-2100,OZ=-6400,dsm=new Float32Array(DW*DH).fill(-5); // tallest point per 8 m cell, for shadows and tapping
const mat=new T.ShaderMaterial({uniforms:U,vertexShader:`attribute vec4 att;varying vec3 col;uniform float px,sweep,den,mode,any,sunUp;uniform sampler2D sh;
vec3 ramp(float h){vec3 a=vec3(.02,.035,.13),b=vec3(.03,.16,.42),c=vec3(.10,.48,.66),d=vec3(.62,.86,.86),e=vec3(1.,.93,.78);h=sqrt(h/400.);return h<.22?mix(a,b,h/.22):h<.45?mix(b,c,(h-.22)/.23):h<.72?mix(c,d,(h-.45)/.27):mix(d,e,min(1.,(h-.72)/.25));}
void main(){vec4 v=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*v;float d=-v.z,h=att.z*2.,k=att.y,I=att.x/63.;
 vec3 w=(modelMatrix*vec4(position,1.)).xyz;if(k>1.5&&w.y-h<1.6)k=0.; // boats and piers stand at water level, so they are not trees

 float s=(k<.5?6.6:k<1.5?4.3:6.)*den*px/d;float c=px*.0045;gl_PointSize=max(1.,s<c?s:c+(s-c)*.12); // close up, dots stop growing so walls stay fine-grained
 if(mode<.5)col=k>1.5?vec3(.03,.17,.12):ramp(h);
 else if(mode<1.5)col=k>1.5?vec3(.16,.72,.34)*(.7+min(h,24.)/40.):k>.5?vec3(.13,.17,.25)*(.7+h/260.):vec3(.035,.045,.08);
 else{vec2 u=(w.xz-vec2(${OX}.,${OZ}.))/vec2(${DW*DX}.,${DH*DX}.);float lit=sunUp*smoothstep(-3.,1.5,w.y-texture2D(sh,u).r);vec3 b=k>1.5?vec3(.30,.50,.24):k>.5?vec3(.80,.78,.74):vec3(.38,.38,.42);col=b*mix(vec3(.05,.10,.26)*mix(.6,1.,sunUp),mix(vec3(1.25,.55,.22),vec3(1.2,1.02,.76),smoothstep(.05,.6,sunUp)),lit);}
 col*=.45+.8*I;if(k<.5&&mode<.5)col*=.62;
 if(att.w>.5)col=vec3(1.7,.42,.12);else if(any>.5)col*=.5;
 float q=-w.z-sweep;if(q>0.)gl_Position=vec4(2.,2.,2.,1.);col+=vec3(.5,.9,1.)*exp(-q*q/3000.)*1.5;
 col*=mix(.55,1.,exp(-d/9000.))*1.15;}`,
 fragmentShader:`varying vec3 col;void main(){vec2 u=gl_PointCoord-.5;if(dot(u,u)>.25)discard;gl_FragColor=vec4(col,1.);}`});
const parts=[];let META,tops,order,polys,cent;
async function fetchBlob(f,cb){const r=await fetch('data/'+f);if(!r.ok)throw new Error(f+' '+r.status);const n=+r.headers.get('content-length')||5.11e6,rd=r.body.getReader(),a=[];let g=0;for(;;){const{done,value}=await rd.read();if(done)break;a.push(value);g+=value.length;cb?.(Math.min(1,g/n))}return new Blob(a,{type:'image/webp'})}
async function loadPart(i){
  const N=META.parts[i],b=await createImageBitmap(await fetchBlob(`p${i}.webp`,f=>{$('prog').style.width=(i+f)/WANT*100+'%'}),{colorSpaceConversion:'none',premultiplyAlpha:'none'}),W=b.width,H=b.height/3,D=[];
  const c=typeof OffscreenCanvas==='function'?new OffscreenCanvas(W,H):Object.assign(document.createElement('canvas'),{width:W,height:H}),x=c.getContext('2d',{willReadFrequently:true});
  for(let j=0;j<3;j++){x.drawImage(b,0,-j*H);D.push(x.getImageData(0,0,W,H).data)}b.close();
  const pos=new Float32Array(N*3),att=new Uint8Array(N*4),[p,q,r]=D;let X=0,Y=0,Z=0;
  for(let k=0;k<N;k++){const o=k*4;X=X+p[o]*256+p[o+1]&65535;Y=Y+p[o+2]*256+q[o]&65535;Z=Z+q[o+1]*256+q[o+2]&65535;
    const e=X/5+META.x0,z=-(Y/4+META.y0),h=Z/20-5;pos[k*3]=e;pos[k*3+1]=h;pos[k*3+2]=z;att[o]=r[o+1]&63;att[o+1]=r[o+1]>>6;att[o+2]=r[o];
    const g=((z-OZ)/DX|0)*DW+((e-OX)/DX|0);if(h>dsm[g])dsm[g]=h}
  const g=new T.BufferGeometry;g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('att',new T.BufferAttribute(att,4));
  const m=new T.Points(g,mat);m.frustumCulled=false;scene.add(m);parts.push({m,pos,att,N});loaded++;U.den.value=Math.sqrt(4/loaded)**.75;
  shadeReady=false;if(sel>=0)mark();if(mode===2)shadows();draw()}

// ---- sun and shadow: for every map cell, the height below which it is in shade -------------------
let dt=null,shadeReady=false;const rt=new T.WebGLRenderTarget(DW,DH,{type:T.HalfFloatType,format:T.RGBAFormat,minFilter:T.LinearFilter,magFilter:T.LinearFilter,depthBuffer:false});U.sh.value=rt.texture;
const sp=new T.ShaderMaterial({depthTest:false,uniforms:{h:{value:null},d:{value:V(0,1,0)}},vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
 fragmentShader:`precision highp float;precision highp sampler2D;varying vec2 u;uniform sampler2D h;uniform vec3 d;void main(){float l=length(d.xz),t=d.y/max(l,1e-4),z=-50.,s=9.;vec2 k=d.xz/max(l,1e-4)/vec2(${DW*DX}.,${DH*DX}.);
 if(d.y>0.)for(int i=0;i<140;i++){vec2 p=u+k*s;if(p.x<0.||p.y<0.||p.x>1.||p.y>1.||t*s>560.)break;z=max(z,texture2D(h,p).r-t*s);s+=6.+s*.022;}gl_FragColor=vec4(z,0.,0.,1.);}`});
const qs=new T.Scene,qm=new T.Mesh(new T.PlaneGeometry(2,2),sp);qm.frustumCulled=false;qs.add(qm);const qc=new T.Camera;
const rad=Math.PI/180;
function sun(t){const c=(t/864e5+2440587.5-2451545)/36525,L=280.46646+36000.76983*c,M=(357.52911+35999.05029*c)*rad,C=(1.914602-.004817*c)*Math.sin(M)+.019993*Math.sin(2*M),l=(L+C-.00569)*rad,e=23.4393*rad,dec=Math.asin(Math.sin(e)*Math.sin(l)),ra=Math.atan2(Math.cos(e)*Math.sin(l),Math.cos(l)),
  h=(280.46061837+13185000.77005374*c-73.9857)*rad-ra,p=40.7484*rad;return{el:Math.asin(Math.sin(p)*Math.sin(dec)+Math.cos(p)*Math.cos(dec)*Math.cos(h)),az:Math.atan2(-Math.sin(h)*Math.cos(dec),Math.cos(p)*Math.sin(dec)-Math.sin(p)*Math.cos(dec)*Math.cos(h))}}
const F=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hourCycle:'h23',year:'numeric',month:'numeric',day:'numeric',hour:'numeric',minute:'numeric'});
function utc(date,min){const[y,m,d]=date.split('-').map(Number),w=Date.UTC(y,m-1,d,0,min),g=w+5*36e5,p=Object.fromEntries(F.formatToParts(g).map(q=>[q.type,+q.value]));return g-(Date.UTC(p.year,p.month-1,p.day,p.hour,p.minute)-w)}
const clock=m=>`${Math.floor(m/60)%12||12}:${String(m%60).padStart(2,'0')} ${m<720?'AM':'PM'}`;
let date=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York'}).format(Date.now()),mins=600;
function shadows(){const t0=utc(date,0),s=sun(t0+mins*6e4),a=s.az-AXIS;
  if(!shadeReady){ // fill empty cells (water, gaps) from their neighbours' lowest, so they cast nothing
    const g=dsm.slice();dt?.dispose();dt=new T.DataTexture(g,DW,DH,T.RedFormat,T.FloatType);dt.needsUpdate=true;sp.uniforms.h.value=dt;shadeReady=true}
  sp.uniforms.d.value.set(Math.sin(a)*Math.cos(s.el),Math.sin(s.el),-Math.cos(a)*Math.cos(s.el));U.sunUp.value=Math.max(0,Math.min(1,s.el/.5+.12))*(s.el>-.01?1:0);
  R.setRenderTarget(rt);R.render(qs,qc);R.setRenderTarget(null);let up=0,dn=0;for(let m=0;m<1440;m+=1)if(sun(t0+m*6e4).el>-.0145){up||=m;dn=m}
  $('clock').textContent=clock(mins);$('time').value=mins;$('date').value=date;$('time').setAttribute('aria-valuetext',clock(mins));$('rise').textContent=`Sunrise ${clock(up)}, sunset ${clock(dn)}. Shadows are from the 2014 skyline.`;draw()}

// ---- drawing: points, then edge shading from depth, then glow --------------------------------------
let comp,base,edl,vw,vh;
function size(){vw=innerWidth;vh=innerHeight;const pr=Math.min(devicePixelRatio,PHONE?1.75:1.5);R.setPixelRatio(pr);R.setSize(vw,vh,false);cam.aspect=vw/vh;aim();
  const w=Math.round(vw*pr),h=Math.round(vh*pr);base?.dispose();base?.depthTexture?.dispose();comp?.dispose();base=new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,depthTexture:new T.DepthTexture(w,h,T.UnsignedIntType)});
  comp=new EffectComposer(R);edl=new ShaderPass(new T.ShaderMaterial({uniforms:{a:{value:base.texture},z:{value:base.depthTexture},r:{value:new T.Vector2(1.3*pr/w,1.3*pr/h)}},vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
   fragmentShader:`precision highp float;precision highp sampler2D;varying vec2 u;uniform sampler2D a,z;uniform vec2 r;float L(vec2 p){float d=texture2D(z,p).r;return log2(${(NEAR*FAR).toFixed(1)}/(${FAR.toFixed(1)}-d*${(FAR-NEAR).toFixed(1)}));}
   void main(){float c=L(u),s=0.;for(int i=0;i<8;i++){float t=float(i)*.785;for(int k=1;k<3;k++)s+=max(0.,c-L(u+vec2(cos(t),sin(t))*r*float(k)));}gl_FragColor=vec4(texture2D(a,u).rgb*(.12+.88*exp(-s*14.)),1.);}`}));
  comp.addPass(edl);if(!PHONE)comp.addPass(new UnrealBloomPass(new T.Vector2(vw,vh),.32,.5,.55));comp.addPass(new OutputPass);U.px.value=h/2/Math.tan(cam.fov*rad/2);draw()}
// keep the subject clear of the panel: shift the picture right on wide screens, up on phones when a card is open
function aim(){const wide=vw>760,p=sel>=0;cam.fov=vw<vh?34:anim?.f??25;cam.setViewOffset(vw,vh,wide?(p?-Math.min(180,vw*.12):0):0,wide?0:p?vh*.09:0,vw,vh);cam.updateProjectionMatrix();if(base)U.px.value=base.height/2/Math.tan(cam.fov*rad/2);draw()}
function render(){parts.forEach((p,i)=>{p.m.visible=i<parts.length-cut});const n=parts.length-cut;U.den.value=Math.sqrt(4/Math.max(1,n))**.75;R.setRenderTarget(base);R.render(scene,cam);R.setRenderTarget(null);comp.render()}

// ---- finding buildings ------------------------------------------------------------------------
let index=[],streets=[],label='';
const inside=(p,x,y)=>{let c=false;for(let i=0,j=p.length-2;i<p.length;j=i,i+=2)if((p[i+1]>y)!==(p[j+1]>y)&&x<(p[j]-p[i])*(y-p[i+1])/(p[j+1]-p[i+1])+p[i])c=!c;return c};
const AB={st:'street',ave:'avenue',av:'avenue',pl:'place',sq:'square',blvd:'boulevard',rd:'road',ln:'lane',dr:'drive',w:'west',e:'east',n:'north',s:'south',first:'1',second:'2',third:'3',fourth:'4',fifth:'5',sixth:'6',seventh:'7',eighth:'8',ninth:'9',tenth:'10',eleventh:'11'};
const norm=s=>s.toLowerCase().replace(/[.,#']/g,'').replace(/\b(\d+)(st|nd|rd|th)\b/g,'$1').split(/[\s-]+/).filter(Boolean).map(t=>AB[t]||t).join(' ').replace(/^(\d+ )?6 avenue/,'$1avenue of the americas');
const ord=s=>s.replace(/\b(\d+)(?= (Avenue|Street))/g,n=>n+(/1[123]$/.test(n)?'th':{1:'st',2:'nd',3:'rd'}[n%10]||'th'));
function search(t){const q=norm(t);if(q.length<2)return[];const out=[],m=q.match(/^(\d+[a-z]?)\s+(.+)/);
  if(m){const near=[];for(const s of streets)if(s.k.startsWith(m[2])||s.k.startsWith('west '+m[2])||s.k.startsWith('east '+m[2])){const b=s.m.get(m[1].toUpperCase())??s.m.get(m[1]);if(b!==undefined)out.push([`${m[1].toUpperCase()} ${ord(s.n)}`,b]);else if(near.length<3){let bb,bd=30;for(const[a,i]of s.m){const d=Math.abs(parseInt(a)-parseInt(m[1]));if(d<bd&&(parseInt(a)-parseInt(m[1]))%2===0){bd=d;bb=[a,i]}}if(bb)near.push([`${bb[0]} ${ord(s.n)}`,bb[1],1])}}
    if(!out.length)out.push(...near)}
  const nm=index.filter(x=>x.k.includes(q)).sort((a,b)=>(b.k.startsWith(q)-a.k.startsWith(q))||tops[b.b]-tops[a.b]).map(x=>[x.n,x.b]);const same=nm.filter(x=>norm(x[0]).startsWith(q)),got=new Set;return[...same,...(m?[]:nm),...out,...nm].filter(x=>!got.has(norm(x[0]))&&got.add(norm(x[0]))).slice(0,7)}
let hits=[],hi=0;
function list(){const L=$('list'),t=$('q').value.trim();hits=search(t);hi=0;L.replaceChildren(...hits.map(([n,b,near],i)=>{const e=document.createElement('li');e.role='option';e.id='o'+i;e.textContent=n+(near?' (closest match)':'');e.setAttribute('aria-selected',!i);e.onpointerdown=v=>{v.preventDefault();choose(i)};return e}));
  if(!hits.length&&t.length>2){const e=document.createElement('li');e.className='none';e.textContent=streets.length?'Nothing found. Try a street address, such as 200 Park Ave.':'Still loading addresses';L.append(e)}
  L.hidden=!L.children.length||t.length<2;$('q').setAttribute('aria-expanded',!L.hidden);$('q').setAttribute('aria-activedescendant',hits.length?'o0':'')}
const shut=()=>{$('list').hidden=true;$('q').setAttribute('aria-expanded',false)};
function choose(i){const h=hits[i];if(!h)return;$('q').value=h[0];shut();$('q').blur();pick(h[1],h[0])}
$('q').oninput=list;$('q').onfocus=()=>{$('q').select();if($('q').value)list()};$('q').onblur=shut;
$('q').onkeydown=e=>{if(e.key==='Enter')choose(hi);else if(e.key==='Escape')shut();else if(/Arrow(Up|Down)/.test(e.key)&&hits.length){e.preventDefault();hi=(hi+(e.key==='ArrowDown'?1:-1)+hits.length)%hits.length;[...$('list').children].forEach((c,i)=>c.setAttribute('aria-selected',i===hi));$('q').setAttribute('aria-activedescendant','o'+hi)}};
let lit=0;
function mark(){lit=0;const p=sel>=0?polys[sel]:null;let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;if(p)for(let i=0;i<p.length;i+=2){x0=Math.min(x0,p[i]);x1=Math.max(x1,p[i]);y0=Math.min(y0,p[i+1]);y1=Math.max(y1,p[i+1])}
  for(const{m,pos,att,N}of parts){for(let k=0;k<N;k++){const o=k*4+3;let v=0;if(p&&att[k*4+1]===1){const x=pos[k*3],y=-pos[k*3+2];if(x>=x0&&x<=x1&&y>=y0&&y<=y1&&inside(p,x,y)){v=1;lit++}}att[o]=v}m.geometry.attributes.att.needsUpdate=true}
  U.any.value=p?1:0;if(p)$('cnt').textContent=`Lit here by ${lit.toLocaleString('en-US')} laser points`}
const nameOf=b=>META.name[b]||firstAddr(b),firstAddr=b=>{for(const s of streets)for(const[a,i]of s.m)if(i===b)return`${a} ${ord(s.n)}`;return'Unnamed building'};
const rankOf=b=>{let r=1;for(const t of tops)if(t>tops[b])r++;return r};
const nth=n=>n.toLocaleString('en-US')+(/1[123]$/.test(n)?'th':{1:'st',2:'nd',3:'rd'}[n%10]||'th');
function facts(){const h=tops[sel],r=rankOf(sel),n=tops.length,p=(n-r)/n*100;return{h:`${Math.round(h)} m`,ft:`${Math.round(h*3.28084).toLocaleString('en-US')} ft`,line:r<=100?`${r===1?'Tallest':nth(r)+' tallest'} of ${n.toLocaleString('en-US')} buildings measured`:p>=50?`Taller than ${p>99?p.toFixed(1):Math.floor(p)}% of ${n.toLocaleString('en-US')} buildings measured`:`Shorter than ${Math.floor(100-p)}% of ${n.toLocaleString('en-US')} buildings, so easy on the stairs`}}
function pick(b,l,fly=true){sel=b;const own=META.name[b];label=own||l||nameOf(b);const f=facts();$('cn').textContent=label;$('big').textContent=`${f.h} (${f.ft})`;$('rank').textContent=f.line;const n=NOTES[own]||(own&&l&&l!==own?l:'');$('note').textContent=n;$('note').hidden=!n;$('card').hidden=false;$('tag').textContent=label;document.body.classList.add('picked');mark();stop();if(fly)visit(b);aim()}
function clear(){sel=-1;mark();$('card').hidden=$('tag').hidden=true;$('q').value='';document.body.classList.remove('picked');aim()}
$('x').onclick=clear;
function visit(b){const[x,z]=cent[b],h=tops[b],g=dsmAt(x,z,1)-h,t=V(x,Math.max(4,h*.5+Math.max(0,g)),z),d=Math.max(420,h*4.6)*(vw<vh?1.35:1);let a=Math.atan2(cam.position.x-x,cam.position.z-z);a=Math.max(-1.1,Math.min(1.1,a));go(t.clone().add(V(Math.sin(a)*d*.86,d*.5,Math.cos(a)*d*.86)),t)}
const dsmAt=(x,z,peak)=>{const i=(x-OX)/DX|0,j=(z-OZ)/DX|0;if(i<1||j<1||i>=DW-1||j>=DH-1)return-5;return dsm[j*DW+i]};

// ---- moving -----------------------------------------------------------------------------------
function go(p,t,ms=2600,then){if(calm){cam.position.copy(p);ctl.target.copy(t);ctl.update();draw();then?.();return}
  const a=cam.position.clone(),b=ctl.target.clone(),mid=a.clone().lerp(p,.5);mid.y=Math.max(mid.y,Math.min(1500,a.distanceTo(p)*.22+120));const c=new T.QuadraticBezierCurve3(a,mid,p);anim={t0:performance.now(),ms,f:cam.fov,step:u=>{const k=u<.5?4*u**3:1-(2-2*u)**3/2;c.getPoint(k,cam.position);ctl.target.lerpVectors(b,t,k)},then}}
const stop=()=>{if(anim){anim=null;$('tour').textContent='Fly the city'}};
const TP=[[1000,520,7900],[250,330,6600],[-1250,300,5300],[-1150,260,3300],[-420,230,1700],[-330,260,650],[300,300,-150],[520,330,-1300],[120,420,-2300],[-500,700,-1500],[-1900,900,900],[-1000,700,5000],[1000,520,7900]].map(p=>V(...p)),TT=[[-330,215,1500],[0,170,4600],[-200,200,4300],[-200,160,600],[0,200,0],[20,240,-100],[250,170,-1500],[-150,60,-3800],[-350,60,-3500],[200,150,500],[100,120,800],[0,150,3000],[-330,215,1500]].map(p=>V(...p));
function tour(){if(anim?.tour)return stop();if(sel>=0)clear();const a=TP.slice(),b=TT.slice();const P=new T.CatmullRomCurve3(a),Q=new T.CatmullRomCurve3(b);$('tour').textContent='Stop';
  const run=()=>{anim={t0:performance.now(),ms:52000,tour:1,step:u=>{P.getPoint(u,cam.position);Q.getPoint(u,ctl.target)}};$('tour').textContent='Stop'};cam.position.distanceTo(TP[0])>50?go(TP[0].clone(),TT[0].clone(),2200,run):run()}
$('tour').onclick=tour;$('around').onclick=()=>{if(sel<0)return;const o=cam.position.clone().sub(ctl.target),s=new T.Spherical().setFromVector3(o),a=s.theta;stop();anim={t0:performance.now(),ms:16000,step:u=>{s.theta=a+u*2*Math.PI;cam.position.setFromSpherical(s).add(ctl.target)}}};
$('view').addEventListener('pointerdown',stop);$('view').addEventListener('wheel',stop,{passive:true});ctl.addEventListener('change',draw);
const keys=new Set;$('view').addEventListener('keydown',e=>{const k=e.key.toLowerCase();if(/^(arrow(up|down|left|right)|[wasdqe])$/.test(k)&&!e.metaKey&&!e.ctrlKey){e.preventDefault();keys.add(k);stop();draw()}});addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));addEventListener('blur',()=>keys.clear());
function steer(dt){const h=k=>k.some(q=>keys.has(q)),d=ctl.target.clone().sub(cam.position),v=Math.max(120,cam.position.y*1.4)*dt,f=d.clone().setY(0).normalize(),r=V(-f.z,0,f.x),m=V(0,0,0);if(h(['arrowup','w']))m.add(f);if(h(['arrowdown','s']))m.sub(f);if(h(['arrowright','d']))m.add(r);if(h(['arrowleft','a']))m.sub(r);m.multiplyScalar(v);cam.position.add(m);ctl.target.add(m);
  const t=(h(['e'])?-1:0)+(h(['q'])?1:0);if(t){d.applyAxisAngle(V(0,1,0),t*dt*.9);ctl.target.copy(cam.position).add(d)}dirty=true}
// tap a building
const ray=new T.Raycaster;let dn=null;const C=$('view');C.addEventListener('pointerdown',e=>{dn=e.isPrimary?[e.clientX,e.clientY]:null});
C.addEventListener('pointerup',e=>{const d=dn;dn=null;if(!d||e.button||Math.hypot(e.clientX-d[0],e.clientY-d[1])>6||!polys)return;const b=hit(e.clientX,e.clientY);if(b>=0&&b!==sel)pick(b,'',false)});
function hit(x,y){ray.setFromCamera(new T.Vector2(x/vw*2-1,1-y/vh*2),cam);const o=ray.ray.origin,d=ray.ray.direction;for(let t=20;t<14000;t+=Math.max(3,t*.0012)){const X=o.x+d.x*t,Y=o.y+d.y*t,Z=o.z+d.z*t;if(Y<-5)break;if(Y<dsmAt(X,Z)){let best=-1,bh=-1;for(let r=0;r<3&&best<0;r++)for(const[a,b]of r?[[r*6,0],[-r*6,0],[0,r*6],[0,-r*6]]:[[0,0]])for(const i of grid.get(((X+a+4000)/100|0)*1000+((Z+b+8000)/100|0))||[])if(tops[i]>bh&&inside(polys[i],X+a,-(Z+b))){best=i;bh=tops[i]}if(best>=0)return best}}return-1}
let grid=new Map;

// ---- buttons ----------------------------------------------------------------------------------
function setMode(m){mode=U.mode.value=m;for(const b of $('mode').children)b.setAttribute('aria-pressed',+b.dataset.m===m);$('sun').hidden=m!==2;document.body.classList.toggle('sun',m===2);if(m===2)shadows();draw()}
$('mode').onclick=e=>{const b=e.target.closest('button');if(b)setMode(+b.dataset.m)};$('time').oninput=e=>{mins=+e.target.value;shadows()};$('date').onchange=e=>{if(/^\d{4}-\d\d-\d\d$/.test(e.target.value))date=e.target.value;shadows()};
$('info').onclick=()=>$('abt').showModal();$('ax').onclick=()=>$('abt').close();$('dx').onclick=()=>$('dlg').close();
let shot=null;
const caption=()=>{const f=facts();return`I found my building in a laser scan of Manhattan. ${label}: ${f.h} tall (${f.ft}). ${f.line}. Every dot in the picture is a real measurement.`};
async function share(){cut=0;render();const c=document.createElement('canvas');c.width=1200;c.height=1200;const x=c.getContext('2d'),s=R.domElement,off=cam.view.offsetX,k=Math.max(1200/vw,1200/vh),q=s.width/vw,w=1200/k,cx=Math.max(w/2,Math.min(vw-w/2,vw/2-off)),h=1200/k;x.drawImage(s,(cx-w/2)*q,(vh-h)/2*q,w*q,h*q,0,0,1200,1200);
  let g=x.createLinearGradient(0,700,0,1200);g.addColorStop(0,'#04050b00');g.addColorStop(.6,'#04050be0');g.addColorStop(1,'#04050b');x.fillStyle=g;x.fillRect(0,700,1200,500);
  const f=facts(),ft=(z,w,t,y,c)=>{x.fillStyle=c;do{x.font=`${w} ${z}px "Familjen Grotesk","Segoe UI",sans-serif`;z-=2}while(x.measureText(t).width>1080);x.fillText(t,60,y)};ft(64,600,label,960,'#eaf4f5');ft(56,600,`${f.h} (${f.ft})`,1032,'#ff8248');ft(34,400,f.line,1086,'#c9dadd');ft(26,400,'City of Light. Every dot is a real laser measurement (USGS, 2014).',1146,'#a9c3cb');
  shot=await new Promise(r=>c.toBlob(r,'image/png'));if($('pic').src)URL.revokeObjectURL($('pic').src);$('pic').src=URL.createObjectURL(shot);$('pic').alt=caption();$('cap').textContent=caption();$('li').href='https://www.linkedin.com/sharing/share-offsite/?url='+encodeURIComponent(LINK);$('dlg').showModal()}
$('share').onclick=share;const flash=(b,t)=>{const o=b.dataset.t||=b.textContent;b.textContent=t;setTimeout(()=>{b.textContent=o},2200)};
$('copy').onclick=async e=>{try{await navigator.clipboard.writeText(caption());flash(e.target,'Copied')}catch{flash(e.target,'Select the text above')}};
let dl=null;$('li').hidden=hosted;if(hosted){$('save').hidden=true;window.claude.use('downloads').then(d=>{dl=d;$('save').hidden=!d})}
$('save').onclick=async e=>{const b=e.target;try{if(hosted)await dl.save({filename:'city-of-light.png',data:shot});else{const a=document.createElement('a');a.href=URL.createObjectURL(shot);a.download='city-of-light.png';a.click()}}catch(x){if(x.code!=='declined')flash(b,'Could not save')}};

// ---- run --------------------------------------------------------------------------------------
let last=performance.now(),slow=0,still=0,ready=0;
function tick(now){requestAnimationFrame(tick);const dt=Math.min(.1,(now-last)/1000);last=now;const mv=!!anim||keys.size>0;
  if(anim){const a=anim,u=Math.max(0,Math.min(1,(now-a.t0)/a.ms));a.step(u);dirty=true;if(u===1&&anim===a){stop();a.then?.()}}
  if(keys.size)steer(dt);if(!anim)ctl.update();
  if(cam.position.y<12){cam.position.y=12;dirty=true}
  if(U.sweep.value<9000&&loaded){U.sweep.value+=calm?20000:dt*2600;dirty=true}
  if(!dirty){if(cut&&++still>12){cut=0;dirty=true}else return}
  // drop some points while moving if this machine is struggling, and put them back at rest
  if(dirty&&still===0){slow=slow*.9+dt*.1;if(slow>.06&&cut<parts.length-1&&mv){cut++;slow=.03}}still=0;dirty=false;render();
  if(sel>=0){const[x,z]=cent[sel],p=V(x,tops[sel]+4+Math.max(0,groundOf(sel)),z).project(cam),X=(p.x+1)*vw/2,Y=(1-p.y)*vh/2,t=$('tag'),ok=p.z<1&&X>0&&X<vw-40&&Y>90&&Y<vh;t.hidden=!ok;if(ok)t.style.transform=`translate(${X.toFixed(1)}px,${(Y-96).toFixed(1)}px)`}}
const gcache=new Map;function groundOf(b){if(gcache.has(b))return gcache.get(b);const[x,z]=cent[b];let m=1e9;for(let i=-9;i<10;i++)for(let j=-9;j<10;j++){const v=dsmAt(x+i*8,z+j*8);if(v>-4.9)m=Math.min(m,v)}if(m>90)m=0;if(loaded===WANT)gcache.set(b,m);return m}
const WANT=PHONE?2:4;
async function boot(st){
  cam.position.copy(HOME[0]);ctl.target.copy(HOME[1]);size();addEventListener('resize',size);if(vw<vh){cam.position.set(1500,1000,9300);ctl.target.set(60,60,3400)}ctl.update();
  const sj=fetch('data/streets.json').then(r=>r.json());META=await(await fetch('data/buildings.json')).json();tops=META.top;
  polys=META.poly.map(c=>{const o=new Float32Array(c.length);let x=0,y=0;for(let i=0;i<c.length;i+=2){o[i]=x+=c[i];o[i+1]=y+=c[i+1]}return o});
  cent=polys.map(p=>{let a=1e9,b=-1e9,c=1e9,d=-1e9;for(let i=0;i<p.length;i+=2){a=Math.min(a,p[i]);b=Math.max(b,p[i]);c=Math.min(c,p[i+1]);d=Math.max(d,p[i+1])}return[(a+b)/2,-(c+d)/2]});
  polys.forEach((p,i)=>{const s=new Set;for(let j=0;j<p.length;j+=2){const n=(j+2)%p.length,l=Math.max(1,Math.ceil(Math.hypot(p[n]-p[j],p[n+1]-p[j+1])/50));for(let k=0;k<l;k++)s.add(((p[j]+(p[n]-p[j])*k/l+4000)/100|0)*1000+((-(p[j+1]+(p[n+1]-p[j+1])*k/l)+8000)/100|0))}s.add(((cent[i][0]+4000)/100|0)*1000+((cent[i][1]+8000)/100|0));for(const k of s)(grid.get(k)||grid.set(k,[]).get(k)).push(i)});
  index=Object.entries(META.name).map(([b,n])=>({n,b:+b,k:norm(n)}));$('nb').textContent=tops.length.toLocaleString('en-US');$('tot').textContent=(META.parts.slice(0,WANT).reduce((a,b)=>a+b)/1e6).toFixed(1)+' million of them';
  requestAnimationFrame(tick);await loadPart(0);
  const S=await sj;streets=Object.entries(S).map(([n,a])=>{const m=new Map;for(let i=0;i<a.length;i+=2)m.set(a[i],a[i+1]);return{n,k:norm(n),m}});$('q').disabled=false;
  $('try').append(...['Empire State Building','432 Park Avenue','One World Trade Center'].map(n=>{const b=document.createElement('button');b.textContent=n.replace(' Building','').replace('One World Trade Center','One WTC');b.onclick=()=>{const i=index.find(x=>x.n===n);if(i){$('q').value=n;pick(i.b,n)}};return b}));
  if(st?.cam){cam.position.fromArray(st.cam);ctl.target.fromArray(st.tgt);U.sweep.value=9000;date=st.date;mins=st.mins;if(st.sel>=0)pick(st.sel,st.label,false);setMode(st.mode)}
  for(let i=1;i<WANT;i++){$('say').textContent=`Adding detail, ${i} of ${WANT-1}`;await loadPart(i)}
  $('say').textContent=PHONE?'':'Drag to turn, scroll to zoom, tap a building to measure it.';$('prog').style.opacity=0;ready=1;document.documentElement.dataset.ready=1}
const hot=window.claude?.hot;hot?.snapshot?.(()=>({cam:cam.position.toArray(),tgt:ctl.target.toArray(),sel,label,mode,date,mins}));
const begin=s=>boot(s).catch(e=>{console.error(e);$('say').style.display='block';$('say').textContent='The city did not load. Check your connection and reload the page.'});
hot?.ready?hot.ready(begin):begin(hot?.data);
window.__city={cam,ctl,search,pick,setMode,render,get busy(){return!ready||!!anim||dirty||U.sweep.value<9000},get lit(){return lit},hit,facts};
