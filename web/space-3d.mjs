// One fixed orthographic camera for all three MDS coordinates. Grid, ticks,
// floor contours, medoid stems and moving points use this same transform.
const degrees = Math.PI / 180;
const az = 32 * degrees, el = 22 * degrees;
const GRID = 0.5;
const round = value => value.toFixed(2);
const pair = ([x, y]) => round(x) + ' ' + round(y);

export function makeSpace(groups, fit, model, contours, style) {
  const {left, top, width, height, ink, colors, font} = style;
  const limits = [0,1,2].map(axis => {
    const values = groups.map(g => g.xyz[axis]);
    return [Math.floor(Math.min(...values)/GRID)*GRID, Math.ceil(Math.max(...values)/GRID)*GRID];
  });
  const [[x0,x1],[y0,y1],[z0,z1]] = limits;
  function camera([x,y,z]) {
    const cross = Math.sin(az)*x - Math.cos(az)*y;
    return [Math.cos(az)*x + Math.sin(az)*y, Math.sin(el)*cross - Math.cos(el)*z,
      Math.cos(el)*cross + Math.sin(el)*z];
  }
  const corners = limits[0].flatMap(x => limits[1].flatMap(y => limits[2].map(z => camera([x,y,z]))));
  const range = axis => [Math.min(...corners.map(p=>p[axis])), Math.max(...corners.map(p=>p[axis]))];
  const [u0,u1] = range(0), [v0,v1] = range(1);
  const scale = Math.min(width/(u1-u0),height/(v1-v0));
  function project(p) {
    const [u,v,depth] = camera(p);
    return [left+width/2+(u-(u1+u0)/2)*scale,top+height/2+(v-(v1+v0)/2)*scale,depth];
  }
  function path(points, attributes, closed=false) {
    const shape=points.map((p,i)=>(i?'L':'M')+pair(project(p))).join('')+(closed?'Z':'');
    return `<path d="${shape}" ${attributes}/>`;
  }
  const stroke=(color,opacity,w=1)=>`fill="none" stroke="${color}" stroke-width="${w}" opacity="${opacity}"`;
  const label=(p,dx,dy,value,size,anchor='middle',opacity=1)=>{
    const [x,y]=project(p);
    return `<text x="${round(x+dx)}" y="${round(y+dy)}" font-family="${font}" font-size="${size}" fill="${ink}" text-anchor="${anchor}" opacity="${opacity}">${value}</text>`;
  };
  let svg=path([[x0,y0,z0],[x1,y0,z0],[x1,y1,z0],[x0,y1,z0]],'fill="#344049" stroke="#647480"',true);
  svg+=path([[x0,y0,z0],[x0,y1,z0],[x0,y1,z1],[x0,y0,z1]],'fill="#566B78" fill-opacity=".09"',true);
  for(let x=x0;x<=x1;x+=GRID) svg+=path([[x,y0,z0],[x,y1,z0]],stroke(ink,Number.isInteger(x)?.32:.12));
  for(let y=y0;y<=y1;y+=GRID) svg+=path([[x0,y,z0],[x1,y,z0]],stroke(ink,Number.isInteger(y)?.32:.12));
  for(let z=Math.ceil(z0);z<=z1;z++) svg+=path([[x0,y0,z],[x0,y1,z]],stroke(ink,.13));
  for(const c of contours) svg+=path(c.points.map(([x,y])=>[x,y,z0]),stroke(colors[0],.35+.55*c.level,1.5));

  const origin=[x0,y0,z0];
  svg+=path([origin,[x1,y0,z0]],stroke(ink,.85,1.7));
  svg+=path([[x1,y0,z0],[x1,y1,z0]],stroke(ink,.85,1.7));
  svg+=path([origin,[x0,y0,z1]],stroke(ink,.85,1.7));
  for(let i=Math.ceil(x0);i<=x1;i++) svg+=label([i,y0,z0],-2,19,i,15,'middle',.70);
  for(let i=Math.ceil(y0);i<=y1;i++) svg+=label([x1,i,z0],9,14,i,15,'start',.70);
  for(let i=Math.ceil(z0);i<=z1;i++) svg+=label([x0,y0,i],-9,5,i,15,'end',.70);
  svg+=label([(x0+x1)/2,y0,z0],-5,43,'MDS 1',19)
    +label([x1,(y0+y1)/2,z0],33,31,'MDS 2',19)
    +label([x0,y0,z1],-6,-12,'MDS 3',19);

  // Connect two nearest distinct designs in the same full-distance cluster.
  const edges=new Set();
  for(const g of groups) {
    const near=groups.filter(h=>h.id!==g.id && h.label===g.label)
      .sort((a,b)=>model.D[g.id][a.id]-model.D[g.id][b.id]).slice(0,2);
    for(const h of near) {
      const key=[Math.min(g.id,h.id),Math.max(g.id,h.id)].join('/');
      if(edges.has(key)) continue;
      edges.add(key);
      svg+=path([g.xyz,h.xyz],stroke(colors[g.label],.46,1.4));
    }
  }
  for(const [j,id] of fit.centers.entries()) {
    const g=groups.find(g=>g.id===id), [x,y,z]=g.xyz, floor=[x,y,z0], [px,py]=project(floor);
    svg+=path([floor,[x,y,z]],stroke(colors[j],.78,1.5)+' stroke-dasharray="4 4"');
    svg+=`<ellipse cx="${round(px)}" cy="${round(py)}" rx="8" ry="3" fill="none" stroke="${colors[j]}" stroke-width="1.5"/>`;
  }
  return {project, backdrop:svg};
}
