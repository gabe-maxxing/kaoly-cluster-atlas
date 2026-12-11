// SVG scene graph shared by the browser and the GIF exporter.
// Distances, representative IDs, graph edges, matrix cells and point positions
// come from the dataset. Grid lines and camera movement are presentation only.
const W=800, BG='#101619', FG='#f4eddd', SOFT='#b6c1bd', DIM='#849b99';
const CL=['#ff9251','#71e1db','#d4afff'];
export const duration=20, chapters=[0,5,10,15];
const clamp=v=>Math.max(0,Math.min(1,v));
const fmt=x=>Number(x).toFixed(2);
const mix=(a,b,t)=>a+(b-a)*t;
const rect=(x,y,w,h,fill,op=1)=>'<rect x="'+fmt(x)+'" y="'+fmt(y)+'" width="'+fmt(w)+'" height="'+fmt(h)+'" fill="'+fill+'" opacity="'+op+'"/>';
const cir=(x,y,r,c,op=1,outline=false)=>'<circle cx="'+fmt(x)+'" cy="'+fmt(y)+'" r="'+fmt(r)+'" '+(outline?'fill="none" stroke="'+c+'" stroke-width="1.5"':'fill="'+c+'"')+' opacity="'+op+'"/>';
const seg=(a,b,c,width=1,op=1)=>'<path d="M'+fmt(a[0])+' '+fmt(a[1])+'L'+fmt(b[0])+' '+fmt(b[1])+'" fill="none" stroke="'+c+'" stroke-width="'+width+'" opacity="'+op+'"/>';
const txt=(x,y,s,size=17,c=FG,mode='sans',anchor='start')=>'<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'" font-family="'+({mono:'Menlo,monospace',serif:'Georgia,serif',sans:'Helvetica Neue,Arial,sans-serif'}[mode])+'" font-size="'+size+'" fill="'+c+'">'+s+'</text>';
const image=(x,y,w,h,href)=>'<image x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" xlink:href="'+href+'"/>';
const header=(id,title,sub)=>txt(42,43,'KAOLY   /   VISUAL COMPUTING',15,CL[0],'mono')+txt(757,43,'STUDY 01  /  '+id,14,DIM,'mono','end')+seg([42,60],[758,60],'#354649')+txt(42,123,title,52,FG,'serif')+txt(44,162,sub,20,SOFT);
const foot=(n,formula,detail)=>seg([42,675],[758,675],'#354649')+txt(44,713,formula,22,FG,'mono')+txt(44,753,detail,18,SOFT)+txt(757,753,'0'+n+' / 04',13,DIM,'mono','end');
function hot(t){
 const ramp=[[17,28,34],[32,69,87],[49,129,140],[225,169,102],[255,233,181]];
 const p=clamp(t)*(ramp.length-1),k=Math.min(ramp.length-2,Math.floor(p));
 return 'rgb('+ramp[k].map((v,i)=>Math.round(mix(v,ramp[k+1][i],p-k))).join(',')+')';
}
export function makeScene(model,projection,meta,assets) {
 const {D,unique,fits}=model;
 if(unique.join()!=projection.unique.join())throw Error('Projection / feature mismatch');
 const xyz=projection.xyz, n=unique.length,final=fits[2];
 const clusters=unique.map(i=>final.labels[i]), indices=Object.fromEntries(unique.map((id,j)=>[id,j]));
 const graph=new Map();
 unique.forEach((id,j)=>{
  const neighbors=unique.filter(other=>other!==id).sort((a,b)=>D[id][a]-D[id][b]).slice(0,3);
  neighbors.forEach(other=>{const k=indices[other],a=Math.min(j,k),b=Math.max(j,k);graph.set(a+':'+b,[a,b]);});
 });
 const extent=Math.max(...xyz.map(p=>Math.hypot(...p)));
 function camera(angle,zScale=1){
  const co=Math.cos(angle),si=Math.sin(angle);
  return p=>{
   const x=(p[0]*co+p[2]*si)/extent, z=(p[2]*co-p[0]*si)/extent, y=p[1]/extent;
   return [410+x*285*zScale,420-(y*.94-z*.31)*230*zScale,z];
  };
 }
 function cloud(t,assigned,zoom){
  const project=camera(-.68+.17*t,zoom);
  const pts=xyz.map(project);let s='';
  const floor=(x,z)=>project([x*extent,-extent*.61,z*extent]);
  for(let j=-5;j<=5;j++){s+=seg(floor(j/5,-1),floor(j/5,1),'#385054',.8,.58);s+=seg(floor(-1,j/5),floor(1,j/5),'#385054',.8,.58);}
  for(const [a,b] of graph.values())s+=seg(pts[a],pts[b],assigned&&clusters[a]===clusters[b]?CL[clusters[a]]:'#728d90',1.25,assigned?.4:.52);
  // Incoming pulses move along real nearest-neighbour edges.
  let edgeIndex=0;
  for(const [a,b] of graph.values()){
   if(edgeIndex++%5)continue;
   const q=(t*.42+edgeIndex*.17)%1;s+=cir(mix(pts[a][0],pts[b][0],q),mix(pts[a][1],pts[b][1],q),2.2,assigned?CL[clusters[a]]:FG,.86);
  }
  for(const j of pts.map((_,j)=>j).sort((a,b)=>pts[a][2]-pts[b][2])){
   const [x,y,z]=pts[j];const color=assigned?CL[clusters[j]]:'#b4e9e1';
   s+=cir(x,y,7+2*z,color,.10)+cir(x,y,3.8+1.25*z,color);
  }
  if(assigned)final.centers.forEach((id,i)=>{
   const [x,y]=pts[indices[id]];s+=cir(x,y,12+2*Math.sin(t*2.7),CL[i],.8,true);
   const shift=i===0?[-62,-23]:i===1?[18,-17]:[20,26];
   s+=txt(Math.round(x+shift[0]),Math.round(y+shift[1]),'M'+(i+1),17,CL[i],'mono');
  });
  return s;
 }
 const diff=meta.reference,cell=15,ox=417,oy=275;
 const maximum=Math.max(...diff.flat().map(rgb=>Math.hypot(...rgb)));
 const pixelPlot=diff.map((r,y)=>r.map((v,x)=>rect(ox+x*cell,oy+y*cell,cell-1,cell-1,hot(Math.hypot(...v)/maximum))).join('')).join('');
 const ord=[...unique].sort((a,b)=>final.labels[a]-final.labels[b]||D[a][final.centers[final.labels[a]]]-D[b][final.centers[final.labels[b]]]);
 const maxD=Math.max(...D.flat()),side=10.4,mx=49,my=234;
 const matrix=ord.map((id,y)=>ord.map((other,x)=>rect(mx+x*side,my+y*side,side-.55,side-.55,hot(Math.sqrt(D[id][other]/maxD)))).join('')).join('');
 const head=[header('I','The geometry of 48 avatars','One photograph. Twelve design factors. Two thumbnail scales.'),
 header('II','Subtract the photograph','One fixed shoulder crop isolates the change made by the orange figure.'),
 header('III','Measure every pair','Reading left to right: dark cells are closer, light cells are further apart.'),
 header('IV','Return to real designs','Each ring marks an actual export chosen to represent its cluster.')];
 const footer=[foot(1,'48 exports  →  38 distinct signals','Rotating 3D MDS view. Edges connect three nearest neighbours.'),
 foot(2,'ΔRGB = variant − base','Heat shows RGB magnitude at 48 px. Calculations retain signed channels.'),
 foot(3,'D = ½ (d₉₆ / m₉₆ + d₄₈ / m₄₈)','Each m is the median positive pair distance at that resolution.'),
 foot(4,'min Σᵢ minⱼ D(i, medoidⱼ)','All 8,436 triples checked. Counts include the repeated control exports.')];
 const stills=[
   txt(45,215,'38  /  POINTS',16,DIM,'mono')+txt(756,215,'3D MDS',16,DIM,'mono','end'),
   image(47,250,316,316,assets['crop-2.jpg'])+txt(48,609,'01  /  SHOULDER DETAIL',16,SOFT,'mono')+txt(415,609,'02  /  PIXEL DIFFERENCE',16,SOFT,'mono')+pixelPlot,
   matrix+txt(48,213,'38 × 38  /  DISTINCT SIGNALS',15,DIM,'mono')+txt(495,270,'DISTANCE ROW',16,SOFT,'mono'),
   ''
 ];
   final.centers.forEach((id,j)=>{
    const x=43+j*244;stills[3]+=image(x,553,67,67,assets['crop-'+id+'.jpg'])+txt(x+80,592,String(final.counts[j]),34,CL[j],'mono')+txt(x+80,615,final.counts[j]===1?'EXPORT':'EXPORTS',12,SOFT,'mono')+txt(x,650,meta.repLabels[id],16,FG,'mono');
   });
 const backgrounds=stills.map((content,i)=>rect(0,0,W,W,BG)+head[i]+content+footer[i]);
 function foreground(t){
  t=Math.max(0,Math.min(duration-.001,t));
  const chapter=Math.floor(t/5),steps=[60,21,n,60][chapter];
  const step=Math.min(steps-1,Math.floor((t-chapter*5)*steps/5+1e-8));
  const local=(step+.5)*5/steps;
  let scene='';
  if(chapter===0)scene+=cloud(local,false,1.05);
  if(chapter===1){
   const col=Math.min(20,Math.floor(local/5*21));
   scene+=rect(ox+cell*col,oy,2,17*cell,CL[0],.85)+txt(417,561,'COLUMN  '+String(col+1).padStart(2,'0')+' / 21',16,CL[0],'mono');
  }
  if(chapter===2){
   const row=Math.min(n-1,Math.floor(local/5*n)),id=ord[row];
   scene+=rect(mx,my+row*side,side*n,2,FG)+txt(495,325,'#'+String(id+1).padStart(2,'0'),46,FG,'mono');
   const trace=ord.map((other,j)=>[495+j*6.6,534-D[id][other]/maxD*140]);
   trace.slice(1).forEach((p,j)=>scene+=seg(trace[j],p,CL[1],2));
   scene+=seg([495,535],[747,535],DIM)+txt(495,577,'0',14,DIM,'mono')+txt(747,577,'37',14,DIM,'mono','end')+txt(495,615,'ORDERED BY CLUSTER',14,DIM,'mono');
  }
  if(chapter===3){
   scene+='<g transform="translate(86,48) scale(.78)">'+cloud(local+4,true,.95)+'</g>';

  }
  scene+=rect(0,795,800*(chapter*5+local)/duration,5,CL[0]);
  return {chapter,step,scene};
 }
 return {backgrounds,foreground};
}
export function svgDocument(content){
 return '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 800 800" width="800" height="800">'+content+'</svg>';
}
