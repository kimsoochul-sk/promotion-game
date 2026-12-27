// A simplified high-bypass turbofan, cut open. The engine axis is x, with air entering at the left.
import * as T from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
export function build(canvas,phone){
 const R=new T.WebGLRenderer({canvas,antialias:true});R.toneMapping=T.NeutralToneMapping;R.toneMappingExposure=1.05;R.shadowMap.enabled=true;R.shadowMap.type=T.PCFSoftShadowMap;
 const s=new T.Scene,BG='#dce3e4';s.background=new T.Color(BG);s.environment=new T.PMREMGenerator(R).fromScene(new RoomEnvironment,.03).texture;s.environmentIntensity=.75;
 const sun=new T.DirectionalLight('#fff6ea',2.6);sun.position.set(-5,11,9);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-9,right:9,top:9,bottom:-9,far:40});sun.shadow.radius=5;sun.shadow.normalBias=.03;s.add(sun);
 const fl=new T.Mesh(new T.PlaneGeometry(200,200),new T.ShadowMaterial({color:'#24404a',opacity:.28}));fl.rotation.x=-Math.PI/2;fl.position.y=-4.1;fl.receiveShadow=true;s.add(fl);
 const E=new T.Group;s.add(E);const M=(c,o)=>new T.MeshPhysicalMaterial({color:c,metalness:.85,roughness:.32,...o}),sh=m=>{m.castShadow=m.receiveShadow=true;return m};
 const mats={fan:M('#7f8b92',{roughness:.26}),lpc:M('#b9c2c6'),hpc:M('#b9c2c6'),hpt:M('#b5b8ba'),lpt:M('#b5b8ba')},drum=M('#6d777c',{roughness:.45}),stat=M('#8f999d',{roughness:.5}),shell=M('#eef2f3',{metalness:.05,roughness:.35,clearcoat:.6,side:T.DoubleSide}),core=M('#a9b4b8',{roughness:.4,side:T.DoubleSide}),cut=new T.MeshStandardMaterial({color:'#12378f',roughness:.7,envMapIntensity:.4,side:T.DoubleSide});
 // shells: a closed profile of [x, r] points turned round the axis, with a wedge left open and its edges painted
 const PC=-.62,wedge=(pts,m,open)=>{const p=pts.map(([x,r])=>new T.Vector2(r,x));p.push(p[0].clone());const a=PC+open/2,g=new T.LatheGeometry(p,120,a,Math.PI*2-open),k=sh(new T.Mesh(g,m)),h=new T.Group;h.add(k);const sp=new T.ShapeGeometry(new T.Shape(p));for(const f of[a,PC-open/2]){const c=new T.Mesh(sp,cut);c.rotation.y=f-Math.PI/2;h.add(c)}h.rotation.z=-Math.PI/2;E.add(h);return h};
 const arc=(ctl,n=40)=>new T.SplineCurve(ctl.map(c=>new T.Vector2(...c))).getPoints(n).map(v=>[v.x,v.y]);
 wedge([...arc([[-4.7,3.12],[-4.62,3.34],[-3.9,3.62],[-2.2,3.72],[0,3.55],[2.3,3.02]]),...arc([[2.3,2.98],[.6,3.16],[-1.2,3.14],[-2.4,3.12],[-3.4,3.06],[-4.4,3],[-4.7,3.12]])],shell,2.5);
 wedge([...arc([[-1.75,1.62],[-1,1.82],[.8,1.98],[2.6,1.98],[4.9,1.72]]),...arc([[4.9,1.68],[4.2,1.8],[3.2,1.5],[2.5,1.44],[1.6,1.3],[.6,1.33],[-.6,1.47],[-1.75,1.6]])],core,2.7);
 const lathe=(pts,m)=>{const k=sh(new T.Mesh(new T.LatheGeometry(pts.map(([x,r])=>new T.Vector2(r,x)),72),m));const h=new T.Group;h.add(k);h.rotation.z=-Math.PI/2;return h};
 // blades
 const blade=(r0,r1,ch,tw,cam=.12,th=.09,cone=0,n=2,m=8)=>{const v=[],ix=[];for(let i=0;i<=n;i++){const f=i/n,a=tw[0]+(tw[1]-tw[0])*f,c=ch[0]+(ch[1]-ch[0])*f,r=r0+(r1-r0)*f;for(let j=0;j<m;j++){const q=j/m*Math.PI*2,x=Math.cos(q)*c/2,z=Math.sin(q)*c*th/2*(1.2-Math.cos(q)*.5)+cam*c*(1-(2*x/c)**2);v.push(x*Math.cos(a)-z*Math.sin(a)+cone*f,r,x*Math.sin(a)+z*Math.cos(a))}}
  for(let i=0;i<n;i++)for(let j=0;j<m;j++){const a=i*m+j,b=i*m+(j+1)%m;ix.push(a,a+m,b,b,a+m,b+m)}const top=n*m;for(let j=1;j<m-1;j++)ix.push(top,top+j+1,top+j);const g=new T.BufferGeometry;g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setIndex(ix);g.computeVertexNormals();return g};
 const O=new T.Object3D,ring=(g,m,n,x,par,off=0)=>{m.side=T.DoubleSide;const k=sh(new T.InstancedMesh(g,m,n));for(let i=0;i<n;i++){O.position.set(x,0,0);O.rotation.set(i/n*Math.PI*2+off,0,0);O.updateMatrix();k.setMatrixAt(i,O.matrix)}par.add(k);return k};
 const lo=new T.Group,hi=new T.Group;E.add(lo,hi);
 ring(blade(.8,3.02,[.85,1.25],[.5,1.12],.09,.055,-.1,9,14),mats.fan,22,-2.75,lo);lo.add(lathe([[-4.15,0],[-4.05,.2],[-3.7,.5],[-3.2,.76],[-2.6,.86],[-2.2,.9],[-2.2,0]],M('#2b363b',{roughness:.3,metalness:.4})));
 {const sp=new T.CatmullRomCurve3([...Array(26)].map((_,i)=>{const f=i/25,x=-4.1+f*1.05,r=.12+Math.sqrt(f)*.68,a=f*5;return new T.Vector3(x,Math.cos(a)*r,Math.sin(a)*r)}));lo.add(new T.Mesh(new T.TubeGeometry(sp,60,.035,8),new T.MeshStandardMaterial({color:'#fff'})))}
 ring(blade(1.7,3.14,[.7,.7],[.1,.05],.05,.08),stat,30,-.9,E);
 R.shadowMap.autoUpdate=false;R.shadowMap.needsUpdate=true;
 const L=(a,b,f)=>a+(b-a)*f,st=(n,x0,x1,h,t,cnt,ch,par,m,tw,cam)=>{for(let i=0;i<n;i++){const f=n>1?i/(n-1):0,x=L(x0,x1,f);ring(blade(L(h[0],h[1],f),L(t[0],t[1],f),[ch,ch*.9],tw,cam),m,cnt,x,par,i*.3)}};
 st(3,-1.6,-.85,[1,1.02],[1.52,1.44],38,.2,lo,mats.lpc,[.6,.9]);st(3,-1.4,-.65,[1.02,1.02],[1.52,1.43],40,.13,E,stat,[-.4,-.4]);
 st(8,-.35,1.35,[.86,1.02],[1.38,1.24],44,.15,hi,mats.hpc,[.6,.85]);st(8,-.23,1.45,[.88,1.03],[1.37,1.24],46,.09,E,stat,[-.4,-.4]);
 st(2,2.66,3,[1,1],[1.4,1.44],40,.22,hi,mats.hpt,[-.7,-1],.24);st(1,2.48,2.48,[1,1],[1.38,1.38],30,.15,E,stat,[.7,.7],.2);
 st(5,3.3,4.5,[1,.92],[1.5,1.74],50,.18,lo,mats.lpt,[-.55,-.95],.22);st(5,3.17,4.37,[1,.93],[1.48,1.72],52,.09,E,stat,[.5,.5],.2);
 lo.add(lathe([[-1.75,.86],[-1.7,.99],[-.6,1.02],[-.55,.8],[-.55,.3]],drum),lathe([[3.15,.3],[3.15,.95],[3.3,.99],[4.6,.91],[4.65,.3]],drum));hi.add(lathe([[-.5,.42],[-.48,.84],[.5,.94],[1.5,1.02],[1.55,.42]],drum),lathe([[2.52,.42],[2.55,.98],[3.1,.99],[3.12,.42]],drum),lathe([[1.5,.44],[2.55,.44]],drum));lo.add(lathe([[-2.3,.24],[4.7,.24]],M('#cdd4d6')));
 E.add(lathe([[4.68,.88],[5.2,.8],[6,.42],[6.5,.12],[6.55,0]],M('#767f83',{roughness:.45})));
 // combustor: a cut ring with flame inside
 const lin=M('#c79b6b',{roughness:.5,side:T.DoubleSide});wedge([[1.62,1.2],[1.75,1.31],[2.3,1.35],[2.44,1.3],[2.44,1.27],[2.3,1.31],[1.77,1.27],[1.66,1.18]],lin,2.7);wedge([[1.62,1],[1.75,.86],[2.3,.86],[2.44,.98],[2.44,1.01],[2.3,.9],[1.77,.9],[1.66,1.02]],lin,2.7);
 const fm=[];for(let i=0;i<20;i++){const g=new T.Mesh(new T.SphereGeometry(.12,14,10),new T.MeshBasicMaterial({color:i%2?'#ffb02e':'#ff7a1a',transparent:true,opacity:.9}));const a=i/20*Math.PI*2;g.position.set(1.98,Math.cos(a)*1.09,Math.sin(a)*1.09);E.add(g);fm.push(g)}const fire=new T.PointLight('#ff8a2a',5,3);fire.position.set(2,1.3,.9);E.add(fire);
 // stand
 for(const x of[-1.6,2.6]){const m=M('#33474f',{metalness:.3,roughness:.6}),a=sh(new T.Mesh(new T.BoxGeometry(.3,x<0?1.1:2.5,2.4),m));a.position.set(x,x<0?-3.75:-3.05,-.9);E.add(a)}
 // sparks for a failure
 const N=140,sp=new T.InstancedMesh(new T.IcosahedronGeometry(.045,0),new T.MeshBasicMaterial({color:'#ff5a1a'}),N),sv=[...Array(N)].map(()=>new T.Vector3),sx=[...Array(N)].map(()=>new T.Vector3);sp.visible=false;sp.frustumCulled=false;E.add(sp);let boom=9;
 const cam=new T.PerspectiveCamera(30,1,.1,200);let yaw=-.32,pit=.2,dn=null,spin=1,ang=0,vw=1,vh=1,mode='intro';const heat={},cur={};for(const k in mats)heat[k]=cur[k]=0;const base={};for(const k in mats)base[k]=mats[k].color.clone();
 canvas.onpointerdown=e=>{dn=[e.clientX,e.clientY,yaw,pit];canvas.setPointerCapture(e.pointerId)};canvas.onpointermove=e=>{if(dn){yaw=dn[2]-(e.clientX-dn[0])*.006;pit=Math.max(-.1,Math.min(1.1,dn[3]+(e.clientY-dn[1])*.005))}};canvas.onpointerup=canvas.onpointercancel=()=>{dn=null};
 const C1=new T.Color('#ff8a2b'),C2=new T.Color('#d3140a'),blk=new T.Color('#1c1a1a');let t=0;
 const A={cam,mode(m){mode=m;A.size()},heat(h){Object.assign(heat,h)},spin(v){spin=v},boom(){boom=0;sp.visible=true;for(let i=0;i<N;i++){sx[i].set(1+Math.random()*2.6,.9,.6);sv[i].set((Math.random()-.2)*7,Math.random()*7,Math.random()*7)}},
 size(w=innerWidth,h=innerHeight,force){vw=w;vh=h;R.setPixelRatio(force?1:Math.min(devicePixelRatio,phone?1.75:2));R.setSize(w,h,false);cam.aspect=w/h;const wide=w>760;A.d=force||wide?Math.max(25,25/Math.min(1,w/h/1.6)):Math.max(33,21/(w/h));if(force)cam.setViewOffset(w,h,0,force.oy*h,w,h);else cam.setViewOffset(w,h,(wide?mode==='play'?.1:mode==='end'?.3:-.17:0)*w,(wide?mode==='play'?.05:.02:mode==='play'?.24:.22)*h,w,h);if(force?.d)A.d=force.d;cam.updateProjectionMatrix()},
 step(dt){t+=dt;ang+=dt*spin*3.2;lo.rotation.x=ang;hi.rotation.x=-ang*1.5;for(const k in mats){cur[k]+=(heat[k]-cur[k])*Math.min(1,dt*6);const h=cur[k],m=mats[k];m.color.copy(base[k]).lerp(C1,Math.min(1,h*1.7)*.8).lerp(C2,Math.max(0,h*1.9-.9)*.85);m.metalness=.85-h*.6;m.emissive.copy(C1).lerp(C2,Math.min(1,h));m.emissiveIntensity=h*h*.85}
  fm.forEach((g,i)=>{g.visible=spin>.02;g.scale.set(1.5+.35*Math.sin(t*17+i*2.1),.85+.15*Math.sin(t*23+i),.85)});fire.intensity=spin>.02?5+Math.sin(t*20):0;boom+=dt;if(sp.visible){for(let i=0;i<N;i++){sv[i].y-=dt*9;sx[i].addScaledVector(sv[i],dt);O.position.copy(sx[i]);O.rotation.set(0,0,0);O.scale.setScalar(Math.max(.01,1.6-boom));O.updateMatrix();sp.setMatrixAt(i,O.matrix)}O.scale.setScalar(1);sp.instanceMatrix.needsUpdate=true;if(boom>1.6)sp.visible=false}
  const k=boom<.7?(.7-boom)*.16:0;E.position.set(Math.sin(t*91)*k,Math.sin(t*77)*k,0);const y=yaw+(mode==='play'?0:Math.sin(t*.25)*.16);cam.position.set(.6+Math.sin(y)*Math.cos(pit)*A.d,-.1+Math.sin(pit)*A.d,Math.cos(y)*Math.cos(pit)*A.d);cam.lookAt(.6,-.1,0);cam.updateMatrixWorld();R.render(s,cam)},
 at(x,y,z){const v=new T.Vector3(x,y,z).project(cam);return[(v.x+1)*vw/2,(1-v.y)*vh/2]},el:R.domElement};A.size();return A}
