import * as T from 'three';
const $=i=>document.getElementById(i),LINK='https://kimsoochul-sk.github.io/promotion-game/food-xray/',hosted=!!window.claude?.use;
const fail=t=>{$('load').textContent=t;throw new Error(t)};
const grab=u=>fetch(u).then(r=>{if(!r.ok)throw 0;return r.json()});
const [D,MOL,CTX]=await Promise.all([grab('data/food.json'),grab('data/molecules.json'),grab('data/context.json')])
  .catch(()=>fail('The label data did not load. Check your connection and reload the page.'));
const P=D.p,INFO=D.i,ROLES=D.roles;
// nutrient bands of 100 g, all of them measured off the label
const BAND=[['satfat','Saturated fat','#ffd166'],['unsat','Other fat','#ffe9a8'],['sugar','Sugars','#ff8fb1'],
 ['ocarb','Other carbohydrate','#c9a227'],['fiber','Fibre','#7fbf6a'],['protein','Protein','#5fc6e8'],
 ['salt','Salt','#e7edf5'],['rest','Everything else, mostly water','#2f3f55']];
function bands(p){
 const n=p.nut,g=k=>Math.max(0,+n[k]||0),sat=Math.min(g('satfat'),g('fat')),fib=Math.min(g('fiber'),g('carb')),sug=Math.min(g('sugar'),g('carb'));
 const salt=g('sodium')/1000*2.5,b={satfat:sat,unsat:Math.max(0,g('fat')-sat),sugar:sug,ocarb:Math.max(0,g('carb')-sug-fib),fiber:fib,protein:g('protein'),salt:salt};
 const used=Object.values(b).reduce((a,c)=>a+c,0);b.rest=Math.max(0,100-used);
 if(used>100){const f=100/used;for(const k in b)if(k!=='rest')b[k]*=f;b.rest=0}
 return b}
const pct=(cat,key,v)=>{const c=CTX[cat]?.[key];if(!c)return null;const q=[0,10,25,50,75,90,100];
 if(v<=c[0])return 0;for(let i=1;i<c.length;i++)if(v<=c[i])return Math.round(q[i-1]+(q[i]-q[i-1])*(c[i]===c[i-1]?1:(v-c[i-1])/(c[i]-c[i-1])));return 100};
// ---- scene ---------------------------------------------------------------------------------
let R;try{R=new T.WebGLRenderer({canvas:$('view'),antialias:true})}catch{fail('This page needs 3D graphics (WebGL), which this browser has turned off.')}
R.setClearColor('#0b0d10');const S=new T.Scene;
S.add(new T.HemisphereLight('#dfeaff','#0a0d12',1.6));const key=new T.DirectionalLight('#fff',2.2);key.position.set(-18,28,34);S.add(key);
const rim=new T.DirectionalLight('#8ab4ff',1);rim.position.set(26,-8,-26);S.add(rim);
const cam=new T.PerspectiveCamera(36,1,.5,900),PH=matchMedia('(pointer:coarse)').matches;
const EL={C:'#aab6c8',H:'#eef3fa',N:'#5d8bff',O:'#ff6a5a',S:'#ffd23f',P:'#ff9f45',Na:'#b388ff',Cl:'#6ee7a8',K:'#c792ea',Ca:'#9fb8d8',Fe:'#d98b5f',Zn:'#9fd8cf',Ti:'#cfd8e3'};
const RAD={H:.26,C:.42,N:.44,O:.42,S:.55,P:.55,Na:.7,Cl:.65,K:.78,Ca:.75,Fe:.7,Zn:.68,Ti:.7};
const O3=new T.Object3D,ball=new T.SphereGeometry(1,18,13),rod=new T.CylinderGeometry(1,1,1,10,1,true),slab=new T.BoxGeometry(1,1,1);
let col=null,tiles=null,mol=null,sel=-1,prod=null,yaw=.5,pit=.12,dist=64,dn=null,auto=0,mode='product';
const V=(x,y,z)=>new T.Vector3(x,y,z),LB=[...Array(34)].map(()=>{const e=document.createElement('span');e.className='lab';e.hidden=true;$('labs').append(e);return e});
function clear(o){if(!o)return;S.remove(o);o.traverse?.(c=>{c.geometry?.dispose?.();});}
function buildColumn(p){            // 100 g of the product as a stack of measured slabs
 clear(col);col=new T.Group();const b=bands(p);let y=-10;
 col.userData.hit=[];
 for(const [k,label,c] of BAND){const h=b[k]/100*20;if(h<=0.0001)continue;
  const m=new T.Mesh(slab,new T.MeshStandardMaterial({color:c,roughness:.45,metalness:.05,transparent:k==='rest',opacity:k==='rest'?.5:1}));
  m.scale.set(7.5,Math.max(h,.06),7.5);m.position.set(-9,y+h/2,0);col.add(m);col.userData.hit.push({y:y+h/2,h,label,g:b[k],c,big:b[k]>=4});y+=h}
 S.add(col)}
function buildTiles(p){             // the ingredient ladder, in label order
 clear(tiles);tiles=new T.Group();tiles.userData.at=[];
 const list=p.ing.slice(0,22);
 list.forEach((it,i)=>{const w=Math.max(1.6,5.2-i*.14),c=new T.Color(ROLES[it.role]?.[1]||'#8ea2c4');
  const m=new T.Mesh(slab,new T.MeshStandardMaterial({color:c,roughness:.4,metalness:.06,transparent:!it.role,opacity:it.role?1:.55}));
  m.scale.set(w,.85,w*.5);m.position.set(8+i*.1,10-i*1.12,0);m.userData.i=i;tiles.add(m);tiles.userData.at.push(m.position.clone())});
 S.add(tiles)}
function buildMol(k){
 clear(mol);mol=null;const d=MOL[k];if(!d)return;
 mol=new T.Group();const n=d.e.length,byc={};
 for(let i=0;i<n;i++)(byc[d.e[i]]??=[]).push(i);
 for(const e in byc){const idx=byc[e],m=new T.InstancedMesh(ball,new T.MeshStandardMaterial({color:EL[e]||'#c0c8d8',roughness:.35,metalness:.08}),idx.length);
  idx.forEach((i,q)=>{O3.position.set(...d.xyz[i]);O3.scale.setScalar(RAD[d.e[i]]||.45);O3.rotation.set(0,0,0);O3.updateMatrix();m.setMatrixAt(q,O3.matrix)});mol.add(m)}
 const bm=new T.InstancedMesh(rod,new T.MeshStandardMaterial({color:'#8d99ab',roughness:.4}),d.b.length);
 d.b.forEach(([i,j],q)=>{const a=V(...d.xyz[i]),bb=V(...d.xyz[j]);O3.position.copy(a).lerp(bb,.5);
  O3.quaternion.setFromUnitVectors(V(0,1,0),bb.clone().sub(a).normalize());O3.scale.set(.12,a.distanceTo(bb),.12);O3.updateMatrix();bm.setMatrixAt(q,O3.matrix)});
 mol.add(bm);mol.scale.setScalar(Math.min(2.6,13/Math.max(...d.xyz.flat().map(Math.abs),4)));S.add(mol)}
// ---- panels --------------------------------------------------------------------------------
const esc=s=>(s||'').replace(/[<>&]/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;'}[c]));
const UNIT={GRM:'g',MLT:'ml',MC:'ml',LTR:'l',KGM:'kg'};
const tidy=s=>{const m=s.match(/^(.*),\s*([^,]{3,})$/);return m&&m[1].toUpperCase().includes(m[2].toUpperCase().slice(0,12))?m[1]:s};
const nice=s=>s.toLowerCase().replace(/\b([a-z])/g,(m,c)=>c.toUpperCase()).replace(/\b(And|Or|Of|With|In|The)\b/g,m=>m.toLowerCase());
function showProduct(id,keepCam){
 const p=P.find(x=>String(x.id)===String(id));if(!p)return;prod=p;sel=-1;mode='product';
 buildColumn(p);buildTiles(p);clear(mol);mol=null;
 $('pcard').hidden=false;$('right').hidden=true;$('pbrand').textContent=p.brand;$('pname').textContent=nice(tidy(p.n));
 $('pmeta').innerHTML=`${esc(p.cat)} · ${p.sh?esc(p.sh)+' · ':''}${p.ss?`${+p.ss} ${UNIT[p.su]||p.su.toLowerCase()} serving · `:''}label updated ${p.date}`;
 const b=bands(p),tot=Object.values(b).reduce((a,c)=>a+c,0)||1;
 $('mass').innerHTML=BAND.filter(([k])=>b[k]>.05).map(([k,l,c])=>`<i style="width:${b[k]/tot*100}%;background:${c}" title="${l}: ${b[k].toFixed(1)} g"></i>`).join('');
 $('leg').innerHTML=BAND.filter(([k])=>b[k]>.4).map(([k,l,c])=>`<span><i class="dot" style="background:${c}"></i>${l} <b>${b[k].toFixed(1)} g</b></span>`).join('');
 const two=p.ing.findIndex(i=>i.under2);
 $('ings').innerHTML=p.ing.slice(0,22).map((it,i)=>{const r=ROLES[it.role],nm=INFO[it.key];
  return (i===two&&two>0?`<p class="two">The label groups everything below here at 2% or less of the product.</p>`:'')+
  `<button data-i="${i}"><i class="dot" style="background:${r?r[1]:'#50596a'}"></i><span style="flex:1">${esc(nice(it.name))}</span>${r?`<span class="tag">${r[0]}</span>`:''}${MOL[it.key]?'<span class="tag">3D</span>':''}</button>`}).join('');
 $('ingh').textContent=`Ingredients, heaviest first (${p.ing.length})`;
 $('q').value='';$('sug').innerHTML='';document.body.classList.add('has');document.body.classList.remove('searching','mol');
 if(!keepCam){dist=innerWidth>900?64:62;auto=0}
 document.title=`${nice(tidy(p.n))} · Food X-Ray`}
function showIngredient(i){
 if(!prod||!prod.ing[i])return;sel=i;mode='mol';const it=prod.ing[i],nf=INFO[it.key],m=MOL[it.key];
 buildMol(it.key);dist=m?(innerWidth>900?26:38):(innerWidth>900?64:62);
 const r=ROLES[it.role];
 $('right').hidden=false;$('mname').textContent=nice(it.name);
 $('mrole').innerHTML=r?`<span style="color:${r[1]}">${r[0]}</span>${it.guess?' <span class="tag">role guessed from the name</span>':''}`:'<span class="tag">not in the ingredient table</span>';
 $('mdoes').textContent=nf?nf.does:'This one is not in the hand-built table, so there is nothing to say about it beyond what the label gives.';
 $('mform').innerHTML=m?`Formula ${m.f} · ${m.mw} g/mol · ${m.e.length} atoms. Shape computed with RDKit, not measured.`
   :nf?.of?`A mixture: ${esc(nf.of)}. No single molecule to draw.`:'';
 const sub=it.sub?.length?`<p class="sub" style="margin:8px 0 0">The label breaks this one down: ${it.sub.map(s=>esc(nice(s.name))).join(', ')}.</p>`:'';
 $('ctx').innerHTML=sub+ranks(prod)+`<p class="sub" style="margin:10px 0 0">${it.under2?'The label puts this ingredient at 2% or less of the product.':'Listed above the 2% line, so it is one of the larger ingredients by weight.'}</p>`;
 document.body.classList.add('mol');
 [...$('ings').children].forEach(c=>c.removeAttribute?.('aria-current'));
 $('ings').querySelector(`[data-i="${i}"]`)?.setAttribute('aria-current','true');
 }
function ranks(p){
 const K=[['sugar','Sugars'],['fat','Fat'],['satfat','Saturated fat'],['sodium','Sodium'],['protein','Protein']];
 const n=CTX[p.cat]?.n;if(!n)return '';
 return `<h2 style="margin-top:14px">Against ${n.toLocaleString()} ${esc(p.cat.toLowerCase())} products</h2>`+K.map(([k,l])=>{
  const v=+p.nut[k];if(!isFinite(v))return '';const q=pct(p.cat,k,v);if(q==null)return '';
  const med=CTX[p.cat][k][3];
  return `<div class="pc"><div style="display:flex;justify-content:space-between;font-size:13px"><span>${l} <b>${v}${k==='sodium'?' mg':' g'}</b></span><span style="color:var(--dim)">median ${med}${k==='sodium'?' mg':' g'}</span></div>
   <div class="rail"><u style="left:0;width:${q}%"></u><i style="left:calc(${q}% - 1px)"></i></div>
   <div style="font-size:12.5px;color:var(--dim)">higher than ${q}% of them</div></div>`}).join('')}
function back(){sel=-1;mode='product';document.body.classList.remove('mol');clear(mol);mol=null;$('right').hidden=true;dist=innerWidth>900?64:62;
 [...$('ings').children].forEach(c=>c.removeAttribute?.('aria-current'))}
// ---- search and input ----------------------------------------------------------------------
let catFilter='';
const cats=[...new Set(P.map(p=>p.cat))].sort();
$('cats').innerHTML=cats.map(c=>`<button data-c="${esc(c)}" aria-pressed="false">${esc(c.replace(/ *[,&].*/,''))}</button>`).join('');
function suggest(){
 const v=$('q').value.trim().toUpperCase();
 const hit=P.filter(p=>(!catFilter||p.cat===catFilter)&&(!v||(p.n+' '+p.brand+' '+p.owner).toUpperCase().includes(v))).slice(0,40);
 $('sug').innerHTML=hit.length?hit.slice(0,12).map(p=>`<li><button data-p="${p.id}"><span style="flex:1"><b>${esc(p.brand)}</b> ${esc(nice(tidy(p.n)).slice(0,46))}</span></button></li>`).join('')
  :'<li style="color:var(--dim);font-size:14px;padding:6px 9px">Nothing here matches. This page ships 1,663 products out of the two million in the USDA database.</li>'}
$('q').oninput=suggest;
$('q').onfocus=()=>document.body.classList.add('searching');
$('q').onblur=()=>setTimeout(()=>{if(!$('q').value)document.body.classList.remove('searching')},200);
$('q').onkeydown=e=>{if(e.key==='Enter'){const b=$('sug').querySelector('button');if(b)showProduct(b.dataset.p)}};
document.body.addEventListener('click',e=>{
 const p=e.target.closest('button[data-p]');if(p)return showProduct(p.dataset.p);
 const i=e.target.closest('button[data-i]');if(i)return showIngredient(+i.dataset.i);
 const c=e.target.closest('button[data-c]');
 if(c){catFilter=catFilter===c.dataset.c?'':c.dataset.c;[...$('cats').children].forEach(b=>b.setAttribute('aria-pressed',b.dataset.c===catFilter));suggest();document.body.classList.add('searching')}});
addEventListener('keydown',e=>{if(document.querySelector('dialog[open]'))return;
 if(e.key==='Escape'){if(mode==='mol')back();else return}
 if(document.activeElement===$('q'))return;
 if(e.key==='/'){e.preventDefault();$('q').focus()}
 if(prod&&(e.key==='ArrowDown'||e.key==='ArrowUp')){e.preventDefault();const n=Math.min(22,prod.ing.length);showIngredient((sel+(e.key==='ArrowDown'?1:n-1)+n)%n)}});
const C=$('view');
C.onpointerdown=e=>{dn=[e.clientX,e.clientY,yaw,pit,0];C.setPointerCapture(e.pointerId)};
C.onpointermove=e=>{if(!dn)return;const dx=e.clientX-dn[0],dy=e.clientY-dn[1];if(Math.abs(dx)+Math.abs(dy)>4)dn[4]=1;
 yaw=dn[2]-dx*.006;pit=Math.max(-1.1,Math.min(1.1,dn[3]+dy*.005))};
C.onpointerup=e=>{const moved=dn&&dn[4];dn=null;if(moved||mode!=='product'||!tiles)return;
 const r=C.getBoundingClientRect(),ray=new T.Raycaster();
 ray.setFromCamera(new T.Vector2((e.clientX-r.left)/r.width*2-1,-((e.clientY-r.top)/r.height)*2+1),cam);
 const h=ray.intersectObjects(tiles.children);if(h.length)showIngredient(h[0].object.userData.i)};
C.onpointercancel=()=>{dn=null};
C.addEventListener('wheel',e=>{e.preventDefault();dist=Math.max(14,Math.min(140,dist*(1+Math.sign(e.deltaY)*.12)))},{passive:false});
$('back').onclick=back;$('about').onclick=()=>$('abt').showModal();$('ax').onclick=()=>$('abt').close();$('dx').onclick=()=>$('dlg').close();
$('lx').onclick=()=>$('lbl').close();
$('label').onclick=()=>{$('raw').textContent=prod.raw;$('lsrc').textContent=`${prod.brand} · USDA FoodData Central record ${prod.id}, label updated ${prod.date}.`;$('lbl').showModal()};
$('nsrc').textContent=`This page ships ${P.length.toLocaleString()} products from ${new Set(P.map(p=>p.brand)).size} familiar brands, out of about two million records in the USDA set (${D.src}).`;
// ---- share ----------------------------------------------------------------------------------
let blob=null;
const capText=()=>{const b=bands(prod),q=pct(prod.cat,'sugar',+prod.nut.sugar),n=CTX[prod.cat]?.n;
 const it=sel>=0?prod.ing[sel]:null,nf=it&&INFO[it.key];
 const one=nf?.does?nf.does.split(/(?<=\.)\s/)[0]:null;
 return `${nice(tidy(prod.n))} by ${prod.brand}, taken apart. Per 100 g the label gives ${b.sugar.toFixed(1)} g of sugars, `
  +`${(b.satfat+b.unsat).toFixed(1)} g of fat and ${b.protein.toFixed(1)} g of protein`
  +(q!=null&&n?`, which puts its sugar above ${q}% of the ${n.toLocaleString()} ${prod.cat.toLowerCase()} products in the USDA database`:'')
  +`, across ${prod.ing.length} ingredients.`
  +(it?` ${nice(it.name)}: ${one||'no note on this one.'}`:'')
  +` Every number is off the label; US rules order ingredients by weight, so the ranking is real and the amounts are not given.`};
$('share').onclick=async()=>{const w=1200,h=1200,pr=R.getPixelRatio(),keepPos=cam.position.clone(),keepMode=mode;
 // the card always shows the whole product, whichever view you were in
 mode='product';if(col){col.visible=true;col.position.x=0}if(tiles)tiles.visible=true;if(mol)mol.visible=false;
 const d=70;cam.position.set(Math.sin(.5)*Math.cos(.1)*d,Math.sin(.1)*d,Math.cos(.5)*Math.cos(.1)*d);
 R.setPixelRatio(1);R.setSize(w,h,false);cam.aspect=1;cam.setViewOffset(w,h,0,-h*.06,w,h);cam.lookAt(0,0,0);cam.updateProjectionMatrix();R.render(S,cam);
 cam.position.copy(keepPos);mode=keepMode;if(mol)mol.visible=true;
 const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');
 x.fillStyle='#0b0d10';x.fillRect(0,0,w,h);x.drawImage(R.domElement,0,0,w,h);
 cam.clearViewOffset();R.setPixelRatio(pr);size();
 const put=(t,s,y,col='#f2f5f8',wt=600,X=64)=>{x.fillStyle=col;x.font=`${wt} ${s}px "IBM Plex Sans",system-ui,sans-serif`;x.fillText(t,X,y)};
 x.fillStyle='#0b0d10e8';x.fillRect(0,0,w,250);x.fillRect(0,h-250,w,250);
 put(prod.brand.toUpperCase(),34,80,'#ffb703',700);
 const title=nice(tidy(prod.n));x.font='700 66px "IBM Plex Sans",system-ui,sans-serif';
 const words=title.split(' '),lines=[];let cur='';
 for(const wd of words){const tryL=cur?cur+' '+wd:wd;if(x.measureText(tryL).width>w-128&&cur){lines.push(cur);cur=wd}else cur=tryL;if(lines.length===2)break}
 if(lines.length<2&&cur)lines.push(cur);
 const fs=lines.length>1?62:74;lines.slice(0,2).forEach((l,i)=>put(i===1&&words.join(' ').length>lines.join(' ').length?l+'…':l,fs,150+i*72,'#f2f5f8',700));
 const b=bands(prod);let X=64;const BW=w-128;
 for(const [k,l,cc] of BAND){const ww=b[k]/100*BW;if(ww<=0.3)continue;x.fillStyle=cc;x.fillRect(X,h-212,ww,30);X+=ww}
 put('100 g of it',26,h-226,'#98a3b3',500);
 const sug=b.sugar.toFixed(1),fat=(b.satfat+b.unsat).toFixed(1);
 put(`${sug} g sugars · ${fat} g fat · ${b.protein.toFixed(1)} g protein · ${prod.ing.length} ingredients`,38,h-130,'#f2f5f8',700);
 const q=pct(prod.cat,'sugar',+prod.nut.sugar),nn=CTX[prod.cat]?.n;
 if(q!=null&&nn)put(`sweeter than ${q}% of the ${nn.toLocaleString()} ${prod.cat.toLowerCase()} products on record`,30,h-88,'#ffb703',600);
 put('Label data, USDA FoodData Central · ingredient order is legal weight order · molecule shapes are computed',22,h-48,'#6b7a93',400);
 blob=await new Promise(r=>c.toBlob(r,'image/png'));if($('pic').src)URL.revokeObjectURL($('pic').src);
 $('pic').src=URL.createObjectURL(blob);$('pic').alt=$('cap').textContent=capText();
 $('li').href='https://www.linkedin.com/sharing/share-offsite/?url='+encodeURIComponent(LINK);$('dlg').showModal()};
const flash=(b,t)=>{const o=b.dataset.t||=b.textContent;b.textContent=t;setTimeout(()=>{b.textContent=o},2200)};
$('copy').onclick=async e=>{try{await navigator.clipboard.writeText(capText());flash(e.target,'Copied')}catch{flash(e.target,'Select the text above')}};
let dl=null;$('li').hidden=hosted;if(hosted){$('save').hidden=true;window.claude.use('downloads').then(d=>{dl=d;$('save').hidden=!d})}
$('save').onclick=async e=>{try{const f=`${prod.brand}-x-ray.png`.replace(/[^\w.-]+/g,'-');
 if(hosted)await dl.save({filename:f,data:blob});else{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=f;a.click()}}
 catch(x){if(x.code!=='declined')flash(e.target,'Could not save')}};
// ---- loop ------------------------------------------------------------------------------------
let vw=1,vh=1;
function size(){vw=innerWidth;vh=innerHeight;R.setPixelRatio(Math.min(devicePixelRatio,PH?1.75:2));R.setSize(vw,vh,false);cam.aspect=vw/vh;
 const wide=vw>1080;cam.setViewOffset(vw,vh,(wide?(mode==='mol'?.02:-.07):0)*vw,(wide?0:(mode==='mol'?.17:-.1))*vh,vw,vh);cam.updateProjectionMatrix()}
let t0=performance.now();
function frame(n){requestAnimationFrame(frame);const dt=Math.min(.05,(n-t0)/1000);t0=n;if(document.hidden)return;
 if(!dn)auto+=dt;const y=yaw+(mode==='mol'?auto*.22:Math.sin(auto*.16)*.14);
 const d=cam.position.length()||dist,nd=d+(dist-d)*Math.min(1,dt*3.2);
 cam.position.set(Math.sin(y)*Math.cos(pit)*nd,Math.sin(pit)*nd,Math.cos(y)*Math.cos(pit)*nd);cam.lookAt(0,0,0);cam.updateMatrixWorld();
 if(col)col.visible=mode==='product';if(tiles)tiles.visible=mode==='product'&&vw>900;if(col)col.position.x=vw>900?0:9;
 if(tiles&&mode==='product')tiles.children.forEach((m,i)=>m.scale.y=i===sel?1.5:.85);
 const taken=[];
 LB.forEach((e,q)=>{
  if(mode!=='product'||!prod||vw<=1080){e.hidden=true;return}
  const isCol=q<(col?.userData.hit.length||0);
  const it=isCol?null:prod.ing[q-(col?.userData.hit.length||0)];
  if(!isCol&&!it){e.hidden=true;return}
  if(isCol&&!col.userData.hit[q].big){e.hidden=true;return}
  const p3=isCol?V(-9,col.userData.hit[q].y,3.9):tiles.userData.at[q-col.userData.hit.length];
  if(!p3){e.hidden=true;return}
  const p=p3.clone().project(cam),X=(p.x+1)*vw/2,Y=(1-p.y)*vh/2;
  e.hidden=p.z>1||X<380||X>(sel>=0?vw-390:vw-60)||Y<12||Y>vh-12||taken.some(([tx,ty])=>Math.abs(ty-Y)<18&&Math.abs(tx-X)<230);
  if(!e.hidden){taken.push([X,Y]);e.textContent=isCol?`${col.userData.hit[q].label} · ${col.userData.hit[q].g.toFixed(1)} g`:(nice(it.name).length>26?nice(it.name).slice(0,25)+'…':nice(it.name));
   e.style.color=isCol?col.userData.hit[q].c:(ROLES[it.role]?.[1]||'#98a3b3');
   e.style.transform=`translate(${(X+10).toFixed(1)}px,${(Y-10).toFixed(1)}px)`}});
 R.render(S,cam)}
addEventListener('resize',size);size();
const first=P.find(p=>/OREO/i.test(p.n)&&/cookie/i.test(p.cat))||P.find(p=>/Oreo/.test(p.brand))||P[0];
suggest();showProduct(first.id);
$('load').remove();requestAnimationFrame(frame);document.documentElement.dataset.ready=1;
window.__f={P,D,MOL,CTX,showProduct,showIngredient,back,bands,pct,capText,get sel(){return sel},get prod(){return prod},get mode(){return mode}};
