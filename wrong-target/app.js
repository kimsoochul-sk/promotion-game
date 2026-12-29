import * as T from 'three';
const $=i=>document.getElementById(i),LINK='https://kimsoochul-sk.github.io/promotion-game/wrong-target/',V=(x,y,z)=>new T.Vector3(x,y,z),hosted=!!window.claude?.use;
const fail=t=>{$('load').textContent=t;throw new Error(t)};
const D=await fetch('data/kinases.json').then(r=>{if(!r.ok)throw 0;return r.json()}).catch(()=>fail('The structure data did not load. Check your connection and reload the page.'));
const K=D.k,N=K.length,IX=new Map(K.map((k,i)=>[k.n,i]));
const FAV=['ABL1','EGFR','CDK2','SRC','JAK2','KIT','BRAF','AURKA','MET','ALK','AKT1','PLK1','CHEK1','GSK3B','FGFR1','KDR','MAPK1','SYK','LCK','RET','FLT3','PRKCB','CDK4','MAPK14'];
let R;try{R=new T.WebGLRenderer({canvas:$('view'),antialias:true})}catch{fail('This page needs 3D graphics (WebGL), which this browser has turned off.')}
R.setClearColor('#080c14');const S=new T.Scene;S.fog=new T.Fog('#080c14',120,400);
S.add(new T.HemisphereLight('#cfe4ff','#0a1020',1.5));const key=new T.DirectionalLight('#ffffff',2.4);key.position.set(-20,30,40);S.add(key);const rim=new T.DirectionalLight('#5aa9ff',1.1);rim.position.set(30,-10,-30);S.add(rim);
const cam=new T.PerspectiveCamera(38,1,.5,900),PH=matchMedia('(pointer:coarse)').matches;
const EL={C:'#9fb3d0',N:'#5d8bff',O:'#ff6a5a',S:'#ffd23f'},TGT='#4aa8ff',OTH='#ff9a3c';
const AA={A:'alanine',R:'arginine',N:'asparagine',D:'aspartate',C:'cysteine',Q:'glutamine',E:'glutamate',G:'glycine',H:'histidine',I:'isoleucine',L:'leucine',K:'lysine',M:'methionine',F:'phenylalanine',P:'proline',S:'serine',T:'threonine',W:'tryptophan',Y:'tyrosine',V:'valine'};
const ball=new T.SphereGeometry(1,16,12),rod=new T.CylinderGeometry(1,1,1,10,1,true),O3=new T.Object3D;
function pocket(k,carbon,dim){
 const g=new T.Group,at=k.xyz,e=k.e,n=at.length,put=[],bonds=[];
 for(let i=0;i<n;i++)for(let j=0;j<i;j++){if(k.ri[i]!==k.ri[j])continue;const d=Math.hypot(at[i][0]-at[j][0],at[i][1]-at[j][1],at[i][2]-at[j][2]);if(d<1.95)bonds.push([i,j,d])}
 const col=i=>e[i]==='C'?carbon:EL[e[i]]||'#c0c8d8';
 const M=c=>new T.MeshStandardMaterial({color:c,roughness:.42,metalness:.05,transparent:dim,opacity:dim?.33:1});
 const byc={};for(let i=0;i<n;i++)(byc[col(i)]??=[]).push(i);
 for(const c in byc){const idx=byc[c],m=new T.InstancedMesh(ball,M(c),idx.length);idx.forEach((i,q)=>{O3.position.set(...at[i]);O3.scale.setScalar(e[i]==='C'?.33:.37);O3.rotation.set(0,0,0);O3.updateMatrix();m.setMatrixAt(q,O3.matrix)});m.userData.idx=idx;g.add(m)}
 const bm=new T.InstancedMesh(rod,M(carbon),bonds.length);bonds.forEach(([i,j,d],q)=>{const a=V(...at[i]),b=V(...at[j]);O3.position.copy(a).lerp(b,.5);O3.quaternion.setFromUnitVectors(V(0,1,0),b.clone().sub(a).normalize());O3.scale.set(.13,d,.13);O3.updateMatrix();bm.setMatrixAt(q,O3.matrix)});g.add(bm);
 g.userData={k,carbon};return g}
// ---- state ---------------------------------------------------------------------------------
let tgt=-1,cmpi=-1,nodes=null,gT=null,gO=null,hoverPos=-1,yaw=.4,pit=.18,dist=120,dn=null,auto=0,marks=null;
const sim=(a,b)=>D.id[a][b],col=v=>v>=.75?'#ff5b48':v>=.55?'#ffb020':'#36d6b0';
const shared=(a,b)=>{const x=K[a].p,y=K[b].p,o=[];for(let i=0;i<x.length;i++)if(x[i]!=='-'&&y[i]!=='-')o.push(i);return o};
function order(t){return K.map((k,i)=>i).filter(i=>i!==t).sort((a,b)=>sim(t,b)-sim(t,a))}
function layout(t){
 if(nodes){S.remove(nodes.m);nodes.m.geometry.dispose()}
 // distance from the middle is how much of the pocket is shared; the kinases are spread evenly
 // over a sphere, in the order the whole-family map puts them, so relatives stay side by side
 const ord=order(t),n=ord.length;
 const gcd=(a,b)=>b?gcd(b,a%b):a;let st=Math.max(1,Math.round(n*.382));while(gcd(st,n)!==1)st++;
 const slot=ord.map((_,q)=>q*st%n);   // ranks spread over the sphere, so the close ones ring the target
 const m=new T.InstancedMesh(new T.IcosahedronGeometry(1,2),new T.MeshStandardMaterial({roughness:.35,metalness:.08}),n),c=new T.Color,pos=[];
 ord.forEach((i,q)=>{const s=sim(t,i),k=slot[q],z=1-2*(k+.5)/n,rr=Math.sqrt(Math.max(0,1-z*z)),a=k*2.399963,r=24+62*Math.pow(1-s,1.1);
  const p=V(Math.cos(a)*rr,z,Math.sin(a)*rr).multiplyScalar(r);
  O3.position.copy(p);O3.scale.setScalar(s>=.75?2:s>=.55?1.45:1);O3.rotation.set(q,q*.7,0);O3.updateMatrix();m.setMatrixAt(q,O3.matrix);
  c.set(col(s));if(s<.55)c.lerp(new T.Color('#0d1524'),.42);m.setColorAt(q,c);pos.push(p)});
 m.instanceColor.needsUpdate=true;S.add(m);nodes={m,ord,pos}}
function setTarget(n,keepCam){
 const t=IX.get(n);if(t==null||t===tgt&&cmpi<0)return;tgt=t;cmpi=-1;
 if(gT){S.remove(gT)}if(gO){S.remove(gO);gO=null}
 gT=pocket(K[t],TGT,false);S.add(gT);layout(t);
 const k=K[t];$('tcard').hidden=false;$('cmp').hidden=true;$('tname').textContent=k.n;
 $('tmeta').innerHTML=`${k.mol?k.mol.replace(/</g,'&lt;')+'<br>':''}PDB ${k.pdb.toUpperCase()} · ${k.res} Å · ${k.lig?`ligand ${k.lig}`:'no ATP-site ligand in this structure'}${(k.alias||[]).length?` · also called ${k.alias.slice(0,3).join(', ')}`:''}${k.mut?.length?`<br><b style="color:var(--warm)">This structure carries ${k.mut.join(', ')} in the pocket.</b>`:''}`;
 const ord=order(t),close=ord.filter(i=>sim(t,i)>=.55).length;
 $('list').innerHTML=ord.slice(0,40).map(i=>{const s=sim(t,i);return `<button data-n="${K[i].n}"><i class="dot" style="background:${col(s)}"></i><span style="flex:1;text-align:left">${K[i].n}</span><span class="bar"><i style="width:${(s*100).toFixed(0)}%;background:${col(s)}"></i></span><span class="pct">${Math.round(s*100)}%</span></button>`}).join('');
 $('q').value='';$('sug').innerHTML='';$('left').classList.add('on');document.body.classList.remove('cmp');
 if(!keepCam){dist=120;auto=0}
 document.title=`${k.n} · The wrong target`}
function compare(n){
 const i=IX.get(n);if(i==null||i===tgt)return;cmpi=i;hoverPos=-1;mark(-1);
 if(gO)S.remove(gO);gO=pocket(K[i],OTH,false);S.add(gO);
 const sh=shared(tgt,i),df=sh.filter(p=>K[tgt].p[p]!==K[i].p[p]),s=sim(tgt,i);
 $('cmp').hidden=false;$('cname').textContent=`${K[tgt].n} vs ${K[i].n}`;
 $('cmeta').innerHTML=`<b style="color:${col(s)}">${sh.length-df.length} of ${sh.length}</b> pocket positions identical · shape differs by ${D.rmsd[tgt][i][0]} Å over ${D.rmsd[tgt][i][1]} positions · PDB ${K[i].pdb.toUpperCase()}, ${K[i].res} Å`;
 $('cpos').textContent='';$('strip').innerHTML=sh.map(p=>{const a=D.ann?.[p],mu=K[tgt].mi?.includes(p)||K[i].mi?.includes(p);
  return `<button class="pos${K[tgt].p[p]!==K[i].p[p]?' d':''}${a?' a':''}${mu?' m':''}" data-p="${p}" title="position ${p+1}${a?' — '+a:''}${mu?' — mutated in one of these structures':''}">${K[tgt].p[p]}<small>${K[i].p[p]}</small></button>`}).join('');
 const gk=sh.find(p=>D.ann?.[p]==='gatekeeper'),gt=gk!=null?`The gatekeeper is ${AA[K[tgt].p[gk]]} in ${K[tgt].n} and ${AA[K[i].p[gk]]} in ${K[i].n}${K[tgt].p[gk]===K[i].p[gk]?', the same residue':', and that is a real difference to work with'}. `:'';
 $('cfoot').innerHTML=df.length?`${gt}${df.length} position${df.length>1?'s':''} differ, shown in red: top letter ${K[tgt].n}, bottom letter ${K[i].n}. That is where selectivity has to come from.`:`${gt}Every shared position is identical. Selectivity here would have to come from outside the pocket.`;
 auto=0;dist=innerWidth>980?76:96;$('left').classList.add('on');document.body.classList.add('cmp')}
function mark(p){
 if(marks){S.remove(marks);marks=null}
 if(p<0||cmpi<0){$('cpos').textContent='';return}
 marks=new T.Group;const out=[];
 for(const[k,c]of[[K[tgt],TGT],[K[cmpi],OTH]]){
  const at=[];for(let i=0;i<k.xyz.length;i++)if(k.ri[i]===p)at.push(k.xyz[i]);
  if(!at.length){out.push(`${k.n} has no residue here`);continue}
  const mid=at.reduce((a,b)=>[a[0]+b[0]/at.length,a[1]+b[1]/at.length,a[2]+b[2]/at.length],[0,0,0]);
  const m=new T.Mesh(new T.SphereGeometry(2.6,20,14),new T.MeshStandardMaterial({color:c,transparent:true,opacity:.3,depthWrite:false}));
  m.position.set(...mid);marks.add(m);out.push(`${k.n} ${AA[k.p[p]]||k.p[p]} ${k.nums[p]}`)}
 S.add(marks);const a=D.ann?.[p];
 $('cpos').innerHTML=`<b>Position ${p+1}${a?` · ${a}`:''}</b><br>${out.join(' · ')}`}
function back(){cmpi=-1;mark(-1);document.body.classList.remove('cmp');if(gO){S.remove(gO);gO=null}$('cmp').hidden=true;dist=120}
// ---- picking and input ---------------------------------------------------------------------
const ray=new T.Raycaster,ptr=new T.Vector2,FAR=new T.Color('#0d1524');let hover=-1;
function pick(ev){if(!nodes||cmpi>=0)return -1;const r=R.domElement.getBoundingClientRect();ptr.set((ev.clientX-r.left)/r.width*2-1,-((ev.clientY-r.top)/r.height)*2+1);ray.setFromCamera(ptr,cam);const h=ray.intersectObject(nodes.m);return h.length?h[0].instanceId:-1}
const C=$('view');
C.onpointerdown=e=>{dn=[e.clientX,e.clientY,yaw,pit,0];C.setPointerCapture(e.pointerId)};
C.onpointermove=e=>{if(dn){const dx=e.clientX-dn[0],dy=e.clientY-dn[1];if(Math.abs(dx)+Math.abs(dy)>4)dn[4]=1;yaw=dn[2]-dx*.006;pit=Math.max(-1.2,Math.min(1.2,dn[3]+dy*.005));return}
 const i=pick(e);if(i!==hover){hover=i;C.style.cursor=i>=0?'pointer':'grab'}};
C.onpointerup=e=>{const moved=dn&&dn[4];dn=null;if(moved)return;const i=pick(e);if(i>=0)compare(K[nodes.ord[i]].n)};
C.onpointercancel=()=>{dn=null};
C.addEventListener('wheel',e=>{e.preventDefault();dist=Math.max(26,Math.min(260,dist*(1+Math.sign(e.deltaY)*.12)))},{passive:false});
addEventListener('keydown',e=>{if(e.key==='Escape'&&cmpi>=0){back();return}if(document.activeElement===$('q')||document.querySelector('dialog[open]'))return;if(e.key==='/'){e.preventDefault();$('q').focus()}});
$('q').oninput=()=>{const v=$('q').value.trim().toUpperCase();if(!v){$('sug').innerHTML='';return}
 const hay=i=>[K[i].n,...(K[i].alias||[]),K[i].mol||''].join(' ').toUpperCase();
 const hit=K.map((k,i)=>i).filter(i=>hay(i).includes(v)).sort((a,b)=>(K[a].n.startsWith(v)?0:1)-(K[b].n.startsWith(v)?0:1)||hay(a).indexOf(v)-hay(b).indexOf(v)||K[a].n.localeCompare(K[b].n)).slice(0,8);
 $('sug').innerHTML=hit.length?hit.map(i=>`<li><button data-n="${K[i].n}"><span style="flex:1"><b>${K[i].n}</b>${(K[i].alias||[]).length?` <span style="color:var(--dim);font-weight:400">${K[i].alias.slice(0,2).join(', ')}</span>`:''}</span><span style="color:var(--dim);font-size:13px">${K[i].res} Å</span></button></li>`).join(''):'<li style="color:var(--dim);font-size:14px;padding:6px 9px">No kinase of that name has a structure here. Only kinases with a published structure appear.</li>'};
$('q').onkeydown=e=>{if(e.key==='Enter'){const b=$('sug').querySelector('button');if(b)setTarget(b.dataset.n)}};
document.body.addEventListener('click',e=>{const b=e.target.closest('button[data-n]');if(b)($('cmp').contains(b)?compare:$('list').contains(b)?compare:setTarget)(b.dataset.n);
 const p=e.target.closest('.pos');if(p){hoverPos=+p.dataset.p;[...$('strip').children].forEach(x=>x.style.outline='');p.style.outline='2px solid var(--ink)';mark(hoverPos)}});
$('chips').innerHTML=FAV.filter(n=>IX.has(n)).slice(0,8).map(n=>`<button data-n="${n}">${n}</button>`).join('');
for(const[i,v]of[['nref',`${D.ref.n}, PDB ${D.ref.pdb.toUpperCase()}, with ${D.ref.lig} in its ATP site`],['npos',D.ref.pos],
  ['nlig',`${K.filter(k=>k.lig).length} of the ${N} have such a molecule; for the other ${K.filter(k=>!k.lig).length} the pocket is read from the apo structure and the panel says so.`],
  ['ncov',`${N} human protein kinases have a structure good enough to appear here.`]])$(i).textContent=v;
$('back').onclick=back;$('again').onclick=()=>{$('left').classList.remove('on');$('q').focus()};$('about').onclick=()=>$('abt').showModal();$('ax').onclick=()=>$('abt').close();$('dx').onclick=()=>$('dlg').close();
// ---- share ----------------------------------------------------------------------------------
let blob=null;const capText=()=>{const t=K[tgt].n,ord=order(tgt),c=ord[0],s=sim(tgt,c),sh=shared(tgt,c),same=sh.filter(p=>K[tgt].p[p]===K[c].p[p]).length,n75=ord.filter(i=>sim(tgt,i)>=.75).length;
 return `${t} is not alone. Of ${N} human kinases with a published structure, ${n75} share at least three quarters of its ATP pocket. The closest, ${K[c].n}, is identical at ${same} of ${sh.length} positions. Pocket shape is not binding, but it is where selectivity problems start.`};
$('share').onclick=async()=>{const w=1200,h=1200,pr=R.getPixelRatio(),keep=cam.position.clone();R.setPixelRatio(1);R.setSize(w,h,false);cam.aspect=1;cam.setViewOffset(w,h,0,-h*.05,w,h);
 if(cmpi>=0)cam.position.multiplyScalar(.84);cam.lookAt(0,0,0);cam.updateProjectionMatrix();R.render(S,cam);cam.position.copy(keep);
 const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.fillStyle='#080c14';x.fillRect(0,0,w,h);x.drawImage(R.domElement,0,0,w,h);
 cam.clearViewOffset();R.setPixelRatio(pr);size();
 const i=cmpi>=0?cmpi:order(tgt)[0],sh=shared(tgt,i),same=sh.filter(p=>K[tgt].p[p]===K[i].p[p]).length;
 const put=(t,s,y,col='#eaf0fb',wt=600,X=64)=>{x.fillStyle=col;x.font=`${wt} ${s}px "IBM Plex Sans",system-ui,sans-serif`;x.fillText(t,X,y)};
 x.fillStyle='#080c14e8';x.fillRect(0,0,w,250);x.fillRect(0,h-210,w,210);
 put(K[tgt].n,96,120,TGT,700);put('binds here. So does:',44,180,'#8ea2c4',500);put(K[i].n,96,h-96,OTH,700);
 x.textAlign='right';put(`${same} of ${sh.length}`,84,h-120,'#eaf0fb',700,w-64);put('pocket positions identical',34,h-76,'#8ea2c4',500,w-64);x.textAlign='left';
 put(`Measured X-ray structures · PDB ${K[tgt].pdb.toUpperCase()} and ${K[i].pdb.toUpperCase()} · pocket shape is not binding`,26,h-28,'#64779c',400);
 blob=await new Promise(r=>c.toBlob(r,'image/png'));if($('pic').src)URL.revokeObjectURL($('pic').src);$('pic').src=URL.createObjectURL(blob);$('pic').alt=$('cap').textContent=capText();
 $('li').href='https://www.linkedin.com/sharing/share-offsite/?url='+encodeURIComponent(LINK);$('dlg').showModal()};
const flash=(b,t)=>{const o=b.dataset.t||=b.textContent;b.textContent=t;setTimeout(()=>{b.textContent=o},2200)};
$('copy').onclick=async e=>{try{await navigator.clipboard.writeText(capText());flash(e.target,'Copied')}catch{flash(e.target,'Select the text above')}};
let dl=null;$('li').hidden=hosted;if(hosted){$('save').hidden=true;window.claude.use('downloads').then(d=>{dl=d;$('save').hidden=!d})}
$('save').onclick=async e=>{try{if(hosted)await dl.save({filename:`${K[tgt].n}-look-alikes.png`,data:blob});else{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`${K[tgt].n}-look-alikes.png`;a.click()}}catch(x){if(x.code!=='declined')flash(e.target,'Could not save')}};
// ---- labels and loop -------------------------------------------------------------------------
const LB=[...Array(10)].map(()=>{const e=document.createElement('span');e.className='lab';e.hidden=true;$('labs').append(e);return e});
let vw=1,vh=1;function size(){vw=innerWidth;vh=innerHeight;R.setPixelRatio(Math.min(devicePixelRatio,PH?1.75:2));R.setSize(vw,vh,false);cam.aspect=vw/vh;const wide=vw>980;cam.setViewOffset(vw,vh,(wide?(cmpi>=0?.005:-.1):0)*vw,(wide?0:(cmpi>=0?.3:-.22))*vh,vw,vh);cam.updateProjectionMatrix()}
let t0=performance.now();function frame(n){requestAnimationFrame(frame);const dt=Math.min(.05,(n-t0)/1000);t0=n;if(document.hidden)return;
 if(!dn)auto+=dt;const y=yaw+(cmpi>=0?Math.sin(auto*.22)*.2:auto*.028);
 const d=cam.position.length()||dist,nd=d+(dist-d)*Math.min(1,dt*3.5);
 cam.position.set(Math.sin(y)*Math.cos(pit)*nd,Math.sin(pit)*nd,Math.cos(y)*Math.cos(pit)*nd);cam.lookAt(0,0,0);cam.updateMatrixWorld();
 if(gT)gT.visible=true;
 if(nodes){nodes.m.visible=cmpi<0;const c=new T.Color;nodes.ord.forEach((i,q)=>{const s=sim(tgt,i);c.set(col(s));if(s<.55)c.lerp(FAR,.42);if(q===hover)c.offsetHSL(0,0,.3);nodes.m.setColorAt(q,c)});nodes.m.instanceColor.needsUpdate=true}
 LB.forEach((e,q)=>{if(cmpi>=0||!nodes||q>=nodes.ord.length){e.hidden=true;return}const i=nodes.ord[q],p=nodes.pos[q].clone().project(cam);const X=(p.x+1)*vw/2,Y=(1-p.y)*vh/2;
  e.hidden=p.z>1||X<(vw>980?370:8)||X>vw-(vw>980?30:8)||Y<10||Y>vh-10;if(!e.hidden){e.textContent=K[i].n;e.style.transform=`translate(${(X+9).toFixed(1)}px,${(Y-9).toFixed(1)}px)`}});
 R.render(S,cam)}
addEventListener('resize',size);size();
const start=FAV.find(n=>IX.has(n))||K[0].n;setTarget(start);
$('load').remove();requestAnimationFrame(frame);document.documentElement.dataset.ready=1;
window.__w={D,K,setTarget,compare,back,get tgt(){return tgt},get cmpi(){return cmpi},order,sim,shared,capText};
