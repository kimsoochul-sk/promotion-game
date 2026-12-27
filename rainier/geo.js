// Map maths for the Rainier model: elevation lookup, sun position, coordinates and trail routing.
// Map coordinates are metres east (x) and south (y) of the north-west corner, in UTM zone 10N.
export const W=582000,N=5203000,SIZE=26000,GRID=2048,CELL=SIZE/GRID;
const rad=Math.PI/180;

export function sampler(H){            // bilinear elevation in metres; H is GRID*GRID, row 0 = north
  return(x,y)=>{
    const u=Math.min(GRID-1.001,Math.max(0,x/CELL-.5)),v=Math.min(GRID-1.001,Math.max(0,y/CELL-.5)),i=u|0,j=v|0,a=u-i,b=v-j,k=j*GRID+i;
    return(H[k]*(1-a)+H[k+1]*a)*(1-b)+(H[k+GRID]*(1-a)+H[k+GRID+1]*a)*b}
}
export function lonlat(x,y){           // inverse UTM, WGS84
  const E=W+x-5e5,Nn=N-y,a=6378137,e2=.00669437999014,k=.9996,ep=e2/(1-e2),M=Nn/k,
  mu=M/(a*(1-e2/4-3*e2*e2/64-5*e2**3/256)),e1=(1-Math.sqrt(1-e2))/(1+Math.sqrt(1-e2)),
  p=mu+(3*e1/2-27*e1**3/32)*Math.sin(2*mu)+(21*e1*e1/16-55*e1**4/32)*Math.sin(4*mu)+151*e1**3/96*Math.sin(6*mu),
  s=Math.sin(p),c=Math.cos(p),t=Math.tan(p)**2,C=ep*c*c,n=a/Math.sqrt(1-e2*s*s),R=a*(1-e2)/(1-e2*s*s)**1.5,D=E/(n*k),
  lat=p-n*Math.tan(p)/R*(D*D/2-(5+3*t+10*C-4*C*C-9*ep)*D**4/24),
  lon=(D-(1+2*t+C)*D**3/6+(5-2*C+28*t-3*C*C+8*ep+24*t*t)*D**5/120)/c;
  return[-123+lon/rad,lat/rad]
}
// Sun azimuth (from true north) and height in radians, NOAA's short formula. t is a UTC time in ms.
export function sun(t,lat=46.853,lon=-121.760){
  const T=(t/864e5+2440587.5-2451545)/36525,L=280.46646+36000.76983*T,M=(357.52911+35999.05029*T)*rad,
  C=(1.914602-.004817*T)*Math.sin(M)+.019993*Math.sin(2*M)+.000289*Math.sin(3*M),
  O=(125.04-1934.136*T)*rad,l=(L+C-.00569-.00478*Math.sin(O))*rad,e=(23.439291-.0130042*T+.00256*Math.cos(O))*rad,
  dec=Math.asin(Math.sin(e)*Math.sin(l)),ra=Math.atan2(Math.cos(e)*Math.sin(l),Math.cos(l)),
  g=(280.46061837+360.98564736629*(T*36525)+lon)*rad,h=g-ra,p=lat*rad,
  el=Math.asin(Math.sin(p)*Math.sin(dec)+Math.cos(p)*Math.cos(dec)*Math.cos(h)),
  az=Math.atan2(-Math.sin(h)*Math.cos(dec),Math.cos(p)*Math.sin(dec)-Math.sin(p)*Math.cos(dec)*Math.cos(h));
  return{az:(az+2*Math.PI)%(2*Math.PI),el:el+(el>-.02?.0003/Math.tan(el+.0031/(el+.0892)):0)}
}
// Unit vector towards the sun in map space: x east, y up, z south. Grid north sits 0.9 degrees off true north here.
export function sunVec(t){const s=sun(t),a=s.az-.904*rad;return[Math.sin(a)*Math.cos(s.el),Math.sin(s.el),-Math.cos(a)*Math.cos(s.el)]}
// Clear line from a point on the ground to the sun?
export function lit(elev,x,y,d,top=4393){
  if(d[1]<=0)return false;const h=Math.hypot(d[0],d[2])||1e-6,z0=elev(x,y)+3;
  for(let s=30;;s*=1.012,s+=4){const X=x+d[0]*s/h,Y=y+d[2]*s/h,z=z0+d[1]/h*s;
    if(z>top||X<0||Y<0||X>SIZE||Y>SIZE)return true;if(elev(X,Y)>z)return false}
}
const fmtLA=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',hourCycle:'h23',year:'numeric',month:'numeric',day:'numeric',hour:'numeric',minute:'numeric'});
export function parkTime(date,min){    // "YYYY-MM-DD" and minutes past midnight at the park, to UTC ms
  const[y,m,d]=date.split('-').map(Number),wall=Date.UTC(y,m-1,d,0,min),g=wall+8*36e5,
  p=Object.fromEntries(fmtLA.formatToParts(g).map(q=>[q.type,+q.value]));
  return g-(Date.UTC(p.year,p.month-1,p.day,p.hour,p.minute)-wall)
}

export function network(T){
  const id=new Map,P=[],A=[],node=(x,y)=>{const k=x*1e5+y;let i=id.get(k);if(i===undefined){i=P.length;id.set(k,i);P.push([x,y]);A.push([])}return i};
  for(const[n,...c]of T.edges){let a=node(c[0],c[1]);for(let i=2;i<c.length;i+=2){const b=node(c[i],c[i+1]);if(a===b)continue;
    const w=Math.hypot(P[a][0]-P[b][0],P[a][1]-P[b][1]);A[a].push([b,w,n]);A[b].push([a,w,n]);a=b}}
  const near=(x,y)=>{let b=-1,d=1e18;P.forEach((p,i)=>{const q=(p[0]-x)**2+(p[1]-y)**2;if(q<d){d=q;b=i}});return{i:b,d:Math.sqrt(d)}};
  function path(a,b){                  // Dijkstra with a binary heap
    const D=new Float64Array(P.length).fill(1/0),F=new Int32Array(P.length).fill(-1),h=[[0,a]];D[a]=0;
    while(h.length){const t=h[0],e=h.pop();if(h.length){let i=0;h[0]=e;for(;;){let c=2*i+1;if(c>=h.length)break;if(c+1<h.length&&h[c+1][0]<h[c][0])c++;if(h[c][0]>=h[i][0])break;[h[i],h[c]]=[h[c],h[i]];i=c}}
      const[d,u]=t;if(u===b)break;if(d>D[u])continue;
      for(const[v,w]of A[u])if(d+w<D[v]){D[v]=d+w;F[v]=u;h.push([d+w,v]);let i=h.length-1;while(i){const p=i-1>>1;if(h[p][0]<=h[i][0])break;[h[i],h[p]]=[h[p],h[i]];i=p}}}
    if(D[b]===1/0)return null;const r=[b];while(r[0]!==a)r.unshift(F[r[0]]);return r}
  const nameOf=(a,b)=>A[a].find(e=>e[0]===b)?.[2];
  return{P,A,near,path,nameOf}
}
// Points every 20 m along a line, with distance, elevation, climb and descent.
export function measure(line,elev,step=20){
  const s=[];let d=0,next=0;
  for(let i=1;i<line.length;i++){const[a,b]=line[i-1],[c,e]=line[i],l=Math.hypot(c-a,e-b);
    while(next<=d+l&&l){const f=(next-d)/l,x=a+(c-a)*f,y=b+(e-b)*f;s.push({x,y,d:next,z:elev(x,y)});next+=step}d+=l}
  if(line.length>1){const[x,y]=line.at(-1);if(!s.length||d-s.at(-1).d>1)s.push({x,y,d,z:elev(x,y)})}
  // smooth over 220 m and ignore wiggles under 6 m, so a mapped line a little off the real path adds no false climbing
  const z=s.map((_,i)=>{let t=0,n=0;for(let j=Math.max(0,i-5);j<=Math.min(s.length-1,i+5);j++){t+=s[j].z;n++}return t/n});
  let up=0,down=0,ref=z[0]??0;for(const v of z){if(v>ref+6){up+=v-ref;ref=v}else if(v<ref-6){down+=ref-v;ref=v}}
  return{s,z,dist:d,up,down,hours:d/4000+up/500}
}
