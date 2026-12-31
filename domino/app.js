import * as T3 from 'three';
const $=i=>document.getElementById(i),LINK='https://kimsoochul-sk.github.io/promotion-game/domino/',hosted=!!window.claude?.use;
const fail=t=>{$('load').textContent=t;throw new Error(t)};
const D=await fetch('data/econ.json').then(r=>{if(!r.ok)throw 0;return r.json()})
 .catch(()=>fail('The input-output tables did not load. Check your connection and reload the page.'));
const IND=D.ind,N=IND.length,BUY=D.buy,SELL=D.sell;
const SECS=[...new Set(IND.map(d=>d.s))].sort();
const PAL=['#58d1ff','#7ee787','#ffb039','#ff8fa3','#b39dff','#5ee0c0','#ffd166','#8ab4ff','#f08c6a','#9fd8cf',
 '#c792ea','#6ee7a8','#e8a0bf','#a0c4ff','#ffc6a0','#88d8c0','#d4a5a5','#9bb1d4','#c6e377','#ef9fbc','#7fd1e8','#dcc48e','#9aa7bd'];
const SCOL={};SECS.forEach((s,i)=>SCOL[s]=PAL[i%PAL.length]);
const money=v=>v>=1e6?'$'+(v/1e6).toFixed(2)+' trillion':v>=1e3?'$'+(v/1e3).toFixed(1)+' billion':'$'+v.toFixed(0)+' million';
const esc=s=>(s||'').replace(/[<>&]/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;'}[c]));
// ---- the model -------------------------------------------------------------------------------
// supply: a dollar of lost output at j costs its customers B[j][i]; demand: a dollar of lost
// demand at j costs its suppliers A[i][j]. Both edge lists are stored by j, so one routine runs both.
const ROUNDS=D.rounds||12;
function spread(j,dir){
 const E=dir==='sup'?SELL:BUY,cum=new Float64Array(N),byRound=[];
 let v=new Float64Array(N);v[j]=1;
 for(let r=0;r<ROUNDS;r++){
  const nx=new Float64Array(N);let sum=0;
  for(let a=0;a<N;a++){const s=v[a];if(s<1e-9)continue;for(const [i,c] of E[a]){nx[i]+=s*c;sum+=s*c}}
  for(let i=0;i<N;i++)cum[i]+=nx[i];
  byRound.push({sum,reach:nx.reduce((a,c)=>a+(c>1e-4?1:0),0),v:nx});v=nx}
 return {cum,byRound,total:cum.reduce((a,c)=>a+c,0)}}
// ---- scene -----------------------------------------------------------------------------------
let R;try{R=new T3.WebGLRenderer({canvas:$('view'),antialias:true})}catch{fail('This page needs 3D graphics (WebGL), which this browser has turned off.')}
R.setClearColor('#07090d');const S=new T3.Scene;
S.add(new T3.HemisphereLight('#cfe2ff','#070a10',1.5));
const key=new T3.DirectionalLight('#fff',1.9);key.position.set(-24,40,26);S.add(key);
const rim=new T3.DirectionalLight('#5aa0ff',.8);rim.position.set(30,6,-30);S.add(rim);
const cam=new T3.PerspectiveCamera(38,1,.5,900),PH=matchMedia('(pointer:coarse)').matches;
const O3=new T3.Object3D,CL=new T3.Color,box=new T3.BoxGeometry(1,1,1);
// layout: angle by sector, radius by how much of its output goes to other industries, height by size
const xs=IND.map(d=>d.x),lo=Math.log(Math.min(...xs)),hi=Math.log(Math.max(...xs));
const bySec={};IND.forEach((d,i)=>(bySec[d.s]??=[]).push(i));
const POS=new Array(N),HGT=new Float32Array(N);
let a0=0;for(const s of SECS){const g=bySec[s],span=Math.PI*2*g.length/N;
 g.sort((p,q)=>IND[q].x-IND[p].x);
 g.forEach((i,k)=>{const d=IND[i],t=a0+span*((k+.5)/g.length),rr=11+31*(1-Math.min(1,d.im)),
  jit=((i*2654435761)%1000/1000-.5)*span*.5;
  HGT[i]=1.1+9*(Math.log(d.x)-lo)/(hi-lo);
  POS[i]=new T3.Vector3(Math.cos(t+jit)*rr,0,Math.sin(t+jit)*rr)});
 a0+=span}
const bars=new T3.InstancedMesh(box,new T3.MeshStandardMaterial({roughness:.45,metalness:.05}),N);
const lost=new T3.InstancedMesh(box,new T3.MeshStandardMaterial({color:'#ff5c47',emissive:'#5e1105',roughness:.35}),N);
bars.instanceColor=new T3.InstancedBufferAttribute(new Float32Array(N*3),3);
S.add(bars);S.add(lost);
const disc=new T3.Mesh(new T3.RingGeometry(9,43,96),new T3.MeshBasicMaterial({color:'#121a25',transparent:true,opacity:.5,side:T3.DoubleSide}));
disc.rotation.x=-Math.PI/2;disc.position.y=-.05;S.add(disc);
const beam=new T3.Mesh(new T3.CylinderGeometry(.14,.14,26,10),new T3.MeshBasicMaterial({color:'#58d1ff',transparent:true,opacity:.5}));
const halo=new T3.Mesh(new T3.RingGeometry(1.2,2.1,32),new T3.MeshBasicMaterial({color:'#58d1ff',transparent:true,opacity:.75,side:T3.DoubleSide}));
halo.rotation.x=-Math.PI/2;beam.visible=halo.visible=false;S.add(beam);S.add(halo);
let sel=-1,dir='sup',res=null,shown=0,playT=0,yaw=.7,pit=.62,dist=innerWidth>1120?165:290,dn=null,auto=0;
// Each bar's own height is that industry's output and never changes. The red column on top is the
// loss it takes from the current shock, scaled against the worst-hit industry so cents are visible;
// the real figure, in cents per dollar of the shock, is in the panel and on the label.
let hitNow=new Float64Array(N),hitMax=1;
function paint(){
 if(res){hitNow=new Float64Array(N);
  for(let r=0;r<shown;r++){const v=res.byRound[r].v;for(let i=0;i<N;i++)hitNow[i]+=v[i]}
  hitMax=Math.max(1e-6,...hitNow)}
 for(let i=0;i<N;i++){
  const d=IND[i],h=HGT[i],p=POS[i],hit=res?hitNow[i]:0;
  O3.position.set(p.x,h/2,p.z);O3.scale.set(.74,h,.74);O3.rotation.set(0,0,0);O3.updateMatrix();
  bars.setMatrixAt(i,O3.matrix);
  const c=i===sel?CL.set('#58d1ff'):CL.set(SCOL[d.s]);
  bars.setColorAt(i,c.multiplyScalar(res&&i!==sel&&hit<1e-5?.22:1));
  if(i===sel){beam.visible=halo.visible=true;beam.position.set(p.x,h+13,p.z);halo.position.set(p.x,.06,p.z)}
  const lh=i===sel?0:(hit>1e-5?.35+9*Math.pow(hit/hitMax,.8):0);
  O3.position.set(p.x,h+lh/2,p.z);O3.scale.set(.86,Math.max(lh,.001),.86);O3.updateMatrix();
  lost.setMatrixAt(i,O3.matrix)}
 bars.instanceMatrix.needsUpdate=true;bars.instanceColor.needsUpdate=true;lost.instanceMatrix.needsUpdate=true}
// ---- panels ----------------------------------------------------------------------------------
function run(j,keep){
 sel=j;res=spread(j,dir);shown=keep?ROUNDS:0;playT=0;
 const d=IND[j],bea=dir==='sup'?d.dn:d.up;
 $('scard').hidden=false;$('right').hidden=false;document.body.classList.add('run','has');
 $('ssec').textContent=d.s;$('sname').textContent=d.n;
 $('sfact').innerHTML=`${money(d.x)} of output in 2017 · sells ${(d.im*100).toFixed(0)}% of it to other industries${d.tr?' · <span class="tag">distribution</span>':''}`;
 $('shead').textContent=dir==='sup'?'If it stops, others lose':'If demand for it goes, others lose';
 const per=res.total;
 $('stot').innerHTML=`${per.toFixed(2)}<small> × the shock</small>`;
 $('ssub').innerHTML=dir==='sup'
  ?`Every $1 billion of output this industry fails to make costs its customers <b>${money(per*1e3)}</b> of their own output, across ${res.byRound.filter(r=>r.sum>1e-6).length} rounds. Worked out on the full tables the figure is ${bea.toFixed(2)}; the small gap is the tiny links this page leaves out.`
  :`Every $1 billion of final demand that disappears here costs suppliers <b>${money(per*1e3)}</b> of output. BEA's published multiplier is ${bea.toFixed(2)}.`;
 $('rbar').innerHTML=res.byRound.slice(0,7).map((r,i)=>{const mx=res.byRound[0].sum||1;
  return `<i title="round ${i+1}: ${r.sum.toFixed(3)} per dollar of the shock, reaching ${r.reach} industries by more than a hundredth of a cent"><u style="height:${Math.max(3,r.sum/mx*100)}%"></u><b>${r.sum>=0.005?r.sum.toFixed(2):''}</b></i>`}).join('');
 $('snote').textContent=dir==='sup'
  ?'Supply direction: the Ghosh model. It assumes no customer can find another supplier, so read it as the worst case, not a forecast.'
  :'Demand direction: the Leontief model, the one BEA publishes. It assumes recipes stay fixed at their 2017 proportions.';
 const order=[...res.cum.keys()].filter(i=>i!==j&&res.cum[i]>1e-5).sort((a,b)=>res.cum[b]-res.cum[a]).slice(0,40);
 const roundOf=i=>{for(let r=0;r<ROUNDS;r++)if(res.byRound[r].v[i]>1e-4)return r+1;return '—'};
 $('hhead').textContent=`Who loses most${dir==='sup'?', per $1 of lost output here':', per $1 of lost demand here'}`;
 $('hits').innerHTML=order.map(i=>`<button data-i="${i}"><span class="r">r${roundOf(i)}</span><span class="n">${esc(IND[i].n)}${IND[i].tr?' <span class="tag">distribution</span>':''}</span><span class="v">${(res.cum[i]*100).toFixed(1)}¢</span></button>`).join('')
  ||'<p class="sub" style="padding:0 9px">Nothing downstream of this one is above a hundredth of a cent.</p>';
 $('hfoot').textContent=`${order.length} of ${N-1} other industries lose more than a thousandth of a cent per dollar. Cents are per dollar of the original shock.`;
 $('q').value='';$('sug').innerHTML='';document.body.classList.remove('searching');
 document.title=`${d.n} · The Domino Effect`;paint()}
const PRESETS=[['Semiconductors','334413'],['Trucking','484000'],['Electric power','221100'],['Oil and gas','211000'],
 ['Steel','331110'],['Air transport','481000'],['Iron ore','212230'],['Plastics resin','325211'],['Warehousing','493000']];
$('pre').innerHTML=PRESETS.filter(([,c])=>IND.some(d=>d.c===c)).map(([n,c])=>`<button data-c="${c}">${n}</button>`).join('');
function suggest(){const v=$('q').value.trim().toLowerCase();
 const score=d=>{const n=d.n.toLowerCase();if(!v)return 0;
  if(n===v)return 0;if(n.startsWith(v))return 1;
  if(new RegExp('\\b'+v.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).test(n))return 2;
  return n.includes(v)?3:4};
 const hit=IND.map((d,i)=>[d,i]).filter(([d])=>!v||d.n.toLowerCase().includes(v)||d.s.toLowerCase().includes(v))
  .sort((a,b)=>score(a[0])-score(b[0])||b[0].x-a[0].x).slice(0,12);
 $('sug').innerHTML=hit.length?hit.map(([d,i])=>`<li><button data-i="${i}"><span class="n">${esc(d.n)}</span><span class="v" style="color:var(--dim);font-weight:400">${money(d.x)}</span></button></li>`).join('')
  :'<li class="sub" style="padding:6px 9px;margin:0">No industry here matches. The tables name 401 of them.</li>'}
$('q').oninput=suggest;$('q').onfocus=()=>document.body.classList.add('searching');
$('q').onkeydown=e=>{if(e.key==='Enter'){const b=$('sug').querySelector('button[data-i]');if(b)run(+b.dataset.i)}};
document.body.addEventListener('click',e=>{
 const i=e.target.closest('button[data-i]');if(i)return run(+i.dataset.i);
 const c=e.target.closest('button[data-c]');if(c)return run(IND.findIndex(d=>d.c===c.dataset.c));
 const s=e.target.closest('#dsup,#ddem');
 if(s){dir=s.id==='dsup'?'sup':'dem';$('dsup').setAttribute('aria-pressed',dir==='sup');$('ddem').setAttribute('aria-pressed',dir==='dem');
  if(sel>=0)run(sel)}});
$('replay').onclick=()=>{if(sel>=0){shown=0;playT=0}};
addEventListener('keydown',e=>{if(document.querySelector('dialog[open]')||document.activeElement===$('q'))return;
 if(e.key==='/'){e.preventDefault();$('q').focus()}
 if(e.key==='Escape'){document.body.classList.remove('run')}
 if(e.key===' '&&sel>=0){e.preventDefault();shown=0;playT=0}});
const C=$('view');
C.onpointerdown=e=>{dn=[e.clientX,e.clientY,yaw,pit,0];C.setPointerCapture(e.pointerId)};
C.onpointermove=e=>{if(!dn)return;const dx=e.clientX-dn[0],dy=e.clientY-dn[1];if(Math.abs(dx)+Math.abs(dy)>4)dn[4]=1;
 yaw=dn[2]-dx*.006;pit=Math.max(.08,Math.min(1.35,dn[3]+dy*.004))};
C.onpointerup=e=>{const moved=dn&&dn[4];dn=null;if(moved)return;
 const r=C.getBoundingClientRect(),ray=new T3.Raycaster();
 ray.setFromCamera(new T3.Vector2((e.clientX-r.left)/r.width*2-1,-((e.clientY-r.top)/r.height)*2+1),cam);
 const h=ray.intersectObject(bars);if(h.length&&h[0].instanceId!=null)run(h[0].instanceId)};
C.onpointercancel=()=>{dn=null};
C.addEventListener('wheel',e=>{e.preventDefault();dist=Math.max(40,Math.min(320,dist*(1+Math.sign(e.deltaY)*.12)))},{passive:false});
$('about').onclick=()=>$('abt').showModal();$('ax').onclick=()=>$('abt').close();$('dx').onclick=()=>$('dlg').close();
$('nind').textContent=N;$('nflow').textContent='$'+D.flows+' trillion';$('nout').textContent='$'+D.out+' trillion';
$('ncell').textContent=(N*N).toLocaleString();$('nerr').textContent=String(D.check);
$('ngap').textContent=`${D.gap[0]}% in the demand direction and ${D.gap[2]}% in the supply direction, and typically ${D.gap[1]}%`;
$('nrnd').textContent=String(ROUNDS);$('ncut').textContent=D.thr.toExponential();
// ---- share -----------------------------------------------------------------------------------
let blob=null;
const capText=()=>{const d=IND[sel],t=res.total,rank=[...res.cum.keys()].filter(i=>i!==sel).sort((a,b)=>res.cum[b]-res.cum[a]);
 const one=rank.find(i=>!IND[i].tr)??rank[0];
 return dir==='sup'
  ?`Stop US ${d.n.toLowerCase()} and, by the Bureau of Economic Analysis input-output tables, every $1 billion of output it fails to make costs its customers ${money(t*1e3)} of their own — ${res.byRound[0].reach} industries hit in the first round, ${res.byRound[1].reach} by the second. The hardest hit producer is ${IND[one].n.toLowerCase()}. Measured flows, a standard method, and no forecasting.`
  :`If final demand for US ${d.n.toLowerCase()} fell by $1 billion, its suppliers would lose ${money(t*1e3)} of output across the chain, by BEA's own published multiplier. ${res.byRound[0].reach} industries feel it in the first round. The hardest hit supplier is ${IND[one].n.toLowerCase()}.`};
$('share').onclick=async()=>{const w=1200,h=1200,pr=R.getPixelRatio(),keepPos=cam.position.clone(),ks=shown;
 shown=ROUNDS;paint();
 R.setPixelRatio(1);R.setSize(w,h,false);cam.aspect=1;cam.setViewOffset(w,h,0,-h*.05,w,h);
 cam.position.setLength(dist*.86);cam.lookAt(0,2,0);cam.updateProjectionMatrix();R.render(S,cam);
 cam.position.copy(keepPos);shown=ks;paint();
 const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');
 x.fillStyle='#07090d';x.fillRect(0,0,w,h);x.drawImage(R.domElement,0,0,w,h);
 cam.clearViewOffset();R.setPixelRatio(pr);size();
 const put=(t,s,y,col='#eef3f9',wt=600,X=64)=>{x.fillStyle=col;x.font=`${wt} ${s}px "IBM Plex Sans",system-ui,sans-serif`;x.fillText(t,X,y)};
 x.fillStyle='#07090de8';x.fillRect(0,0,w,250);x.fillRect(0,h-250,w,250);
 put(dir==='sup'?'IF THIS STOPS':'IF DEMAND FOR THIS GOES',30,78,'#58d1ff',700);
 const nm=IND[sel].n;x.font='700 64px "IBM Plex Sans",system-ui,sans-serif';
 const words=nm.split(' '),lines=[];let cur='';
 for(const wd of words){const t2=cur?cur+' '+wd:wd;if(x.measureText(t2).width>w-128&&cur){lines.push(cur);cur=wd}else cur=t2}
 if(cur)lines.push(cur);lines.slice(0,2).forEach((l,i)=>put(i===1&&lines.length>2?l+'…':l,lines.length>1?58:70,152+i*70,'#eef3f9',700));
 put(`${res.total.toFixed(2)}× the shock, lost downstream`,46,h-150,'#ff5c47',700);
 put(`${res.byRound[0].reach} industries hit in round one, ${res.byRound[1].reach} by round two`,32,h-104,'#eef3f9',600);
 put('US input-output accounts 2017, Bureau of Economic Analysis · measured flows, standard propagation model',21,h-52,'#66748c',400);
 blob=await new Promise(r=>c.toBlob(r,'image/png'));if($('pic').src)URL.revokeObjectURL($('pic').src);
 $('pic').src=URL.createObjectURL(blob);$('pic').alt=$('cap').textContent=capText();
 $('li').href='https://www.linkedin.com/sharing/share-offsite/?url='+encodeURIComponent(LINK);$('dlg').showModal()};
const flash=(b,t)=>{const o=b.dataset.t||=b.textContent;b.textContent=t;setTimeout(()=>{b.textContent=o},2200)};
$('copy').onclick=async e=>{try{await navigator.clipboard.writeText(capText());flash(e.target,'Copied')}catch{flash(e.target,'Select the text above')}};
let dl=null;$('li').hidden=hosted;if(hosted){$('save').hidden=true;window.claude.use('downloads').then(d=>{dl=d;$('save').hidden=!d})}
$('save').onclick=async e=>{try{const f=`${IND[sel].n.slice(0,30)}-domino.png`.replace(/[^\w.-]+/g,'-');
 if(hosted)await dl.save({filename:f,data:blob});else{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=f;a.click()}}
 catch(x){if(x.code!=='declined')flash(e.target,'Could not save')}};
// ---- loop ------------------------------------------------------------------------------------
const LB=[...Array(14)].map(()=>{const e=document.createElement('span');e.className='lab';e.hidden=true;$('labs').append(e);return e});
let vw=1,vh=1;
function size(){vw=innerWidth;vh=innerHeight;R.setPixelRatio(Math.min(devicePixelRatio,PH?1.7:2));R.setSize(vw,vh,false);
 cam.aspect=vw/vh;const wide=vw>1120;cam.setViewOffset(vw,vh,0,(wide?-.04:.08)*vh,vw,vh);cam.updateProjectionMatrix();
 if(!wide)dist=Math.max(dist,290)}
let t0=performance.now();
function frame(n){requestAnimationFrame(frame);const dt=Math.min(.05,(n-t0)/1000);t0=n;if(document.hidden)return;
 if(!dn)auto+=dt;
 if(res&&shown<ROUNDS){playT+=dt;if(playT>(shown===0?.45:.55)){playT=0;shown++;paint()}}
 const y=yaw+(dn?0:Math.sin(auto*.09)*.05);
 const d=cam.position.length()||dist,nd=d+(dist-d)*Math.min(1,dt*3);
 cam.position.set(Math.sin(y)*Math.cos(pit)*nd,Math.sin(pit)*nd,Math.cos(y)*Math.cos(pit)*nd);cam.lookAt(0,2.5,0);cam.updateMatrixWorld();
 const taken=[];
 LB.forEach((e,q)=>{
  if(!res||vw<=1120){e.hidden=true;return}
  const order=LB.__o||(LB.__o=[]);
  const list=q===0?[sel]:(LB.__top||[]);
  const i=q===0?sel:(LB.__top||[])[q-1];
  if(i==null){e.hidden=true;return}
  const p=POS[i].clone().setY(HGT[i]+(i===sel?2:5)).project(cam),X=(p.x+1)*vw/2,Y=(1-p.y)*vh/2;
  e.hidden=p.z>1||X<372||X>vw-388||Y<14||Y>vh-14||taken.some(([tx,ty])=>Math.abs(ty-Y)<17&&Math.abs(tx-X)<200);
  if(!e.hidden){taken.push([X,Y]);const nm=IND[i].n;
   e.textContent=(nm.length>30?nm.slice(0,29)+'…':nm)+(q===0?'':` ${(res.cum[i]*100).toFixed(0)}¢`);
   e.style.color=q===0?'#58d1ff':'#ff8f7e';
   e.style.transform=`translate(${(X+9).toFixed(1)}px,${(Y-9).toFixed(1)}px)`}});
 R.render(S,cam)}
const refreshTop=()=>{LB.__top=res?[...res.cum.keys()].filter(i=>i!==sel).sort((a,b)=>res.cum[b]-res.cum[a]).slice(0,13):[]};
const _run=run;run=function(j,k){_run(j,k);refreshTop()};
// On a narrow screen the summary belongs with the loser list, at the bottom, so the 3D keeps the middle.
let narrow=null;
function reflow(){const n=innerWidth<=1120;if(n===narrow)return;narrow=n;
 if(n)$('right').prepend($('scard'));else $('left').append($('scard'))}
addEventListener('resize',()=>{reflow();size()});reflow();size();paint();
run(IND.findIndex(d=>d.c==='334413'),false);
$('load').remove();requestAnimationFrame(frame);document.documentElement.dataset.ready=1;
window.__d={IND,BUY,SELL,spread,run,money,capText,get sel(){return sel},get res(){return res},get dir(){return dir},
 setDir(x){dir=x;$('dsup').setAttribute('aria-pressed',dir==='sup');$('ddem').setAttribute('aria-pressed',dir==='dem');if(sel>=0)run(sel)},
 finish(){shown=ROUNDS;paint()}};
