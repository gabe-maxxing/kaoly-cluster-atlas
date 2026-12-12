import {makeSpace} from './space-3d.mjs';

export const CANVAS = 800, PHONE = 400;
export const CROP = 224, GAP = 16, CROP_Y = 104, BORDER = 1;
export const MARK_X = 42, MARK_Y = 40, MARK_SIZE = 28, PROGRESS_HEIGHT = 4;
export const DOT_R = 4, BAND_Y0 = 440, BAND_Y1 = 620;
export const REPEAT_OFFSET_MIN = 6, REPEAT_OFFSET_MAX = 10;
export const TEXT_Y = 700, COUNT_Y = 380, TEXT_SIZE = 24, COUNT_SIZE = 44;
export const FPS = 12, DURATION = 21.84;
export const T_CLOSEUPS = 2.25, T_DOTS_IN = 4.25, T_DOTS_FULL = 4.42;
export const T_MERGE = 5.25, T_MERGED = 5.5;
export const T_SLIDE = 9, T_SLID = 9.25, T_COUNTS = 9.25;
export const T_PICK = 14.75, T_TASTE = 18;
const PORTRAIT_SIZE = 320, PORTRAIT_Y = 102;
const INTRO_TITLE_Y = 527, INTRO_TITLE_SIZE = 38, INTRO_SUB_Y = 574, INTRO_SUB_SIZE = 29;
const COLUMN_WIDTH = 3, DOT_SPACING = 14, ROW_GAP = 6;
const SPACE = {left:72, top:172, width:652, height:415};
const DETAIL_SIZE = 146, DETAIL_X = 570, DETAIL_Y = 300;
const DETAIL_VIEWBOX = [654,856,294,294];
const COLORS = ['#F3A361','#83CDF5','#B4DC91'];
const RESULT_NAMES = ['Base contour','180 px figure','Reclining pose'];
export const FONT_FAMILY = 'Helvetica Neue', NUMBER_STYLE = 'tabular-nums';
export const PALETTE = {
  background:'#252729', text:'#F2F1ED', secondaryOpacity:.72,
  mark:'#C45B20', hairline:'#393A3C'
};

// These numbers are study checks. Placement and assets always use the fitted data.
export function checkedShortFit(model) {
  const fit = model.fits[2];
  if (fit?.centers?.join(',') !== '4,14,30' || fit?.counts?.join(',') !== '42,1,5') {
    throw new Error('Kaoly study mismatch. Expected centers [4,14,30] and counts [42,1,5], got '
      + JSON.stringify({centers:fit?.centers, counts:fit?.counts}));
  }
  return fit;
}

export function makeShortPoster(centers, assets) {
  const left = (CANVAS - centers.length * CROP - (centers.length - 1) * GAP) / 2;
  const tiles = centers.map((id, i) => {
    const x = left + i * (CROP + GAP);
    return `<image x="${x}" y="${CROP_Y}" width="${CROP}" height="${CROP}" xlink:href="${assets['crop-' + id + '.jpg']}"/>
      <rect x="${x + BORDER/2}" y="${CROP_Y + BORDER/2}" width="${CROP - BORDER}" height="${CROP - BORDER}" fill="none" stroke="${PALETTE.hairline}" stroke-width="${BORDER}"/>`;
  });
  return `<rect width="${CANVAS}" height="${CANVAS}" fill="${PALETTE.background}"/>
    <image x="${MARK_X}" y="${MARK_Y}" width="${MARK_SIZE}" height="${MARK_SIZE}" xlink:href="${assets.mark}"/>
    ${tiles.join('')}`;
}

function introPoster(assets) {
  const x = (CANVAS - PORTRAIT_SIZE) / 2;
  return `<rect width="${CANVAS}" height="${CANVAS}" fill="${PALETTE.background}"/>
    <image x="${MARK_X}" y="${MARK_Y}" width="${MARK_SIZE}" height="${MARK_SIZE}" xlink:href="${assets.mark}"/>
    <image x="${x}" y="${PORTRAIT_Y}" width="${PORTRAIT_SIZE}" height="${PORTRAIT_SIZE}" xlink:href="${assets.portrait}"/>
    <rect x="${x+BORDER/2}" y="${PORTRAIT_Y+BORDER/2}" width="${PORTRAIT_SIZE-BORDER}" height="${PORTRAIT_SIZE-BORDER}" fill="none" stroke="${PALETTE.hairline}" stroke-width="${BORDER}"/>
    `;
}

function ease(time, start, end) {
  const u = Math.max(0, Math.min(1, (time - start) / (end - start)));
  return u * u * (3 - 2 * u);
}
const mix = (from, to, amount) => from + (to - from) * amount;
const fixed = value => value.toFixed(3);

function prepareSignals(model, projection, fit) {
  if (model.n !== 48 || model.unique.length !== 38 ||
      projection.unique.join() !== model.unique.join() || projection.xyz.length !== model.unique.length) {
    throw Error('Expected the 48-export study and its matching 38-point projection.');
  }
  const groups = model.unique.map((id, i) => {
    const members = model.D[id].flatMap((d, j) => d === 0 ? [j] : []);
    if (!members.includes(id) || members.some(j => fit.labels[j] !== fit.labels[id])) {
      throw Error('Invalid zero-distance group for export ' + id);
    }
    return {id, members, label:fit.labels[id], xyz:projection.xyz[i],
      radius:DOT_R * Math.sqrt(members.length)};
  });
  const members = groups.flatMap(g => g.members);
  if (members.length !== model.n || new Set(members).size !== model.n) throw Error('Incomplete signal partition.');
  const space = makeSpace(groups,fit,model,projection.contours,{
    ...SPACE, ink:PALETTE.text, colors:COLORS, font:FONT_FAMILY
  });
  for (const g of groups) {
    [g.x,g.y,g.depth] = space.project(g.xyz);
    // Export order fixes the offsets of coincident observations on replay.
    const twins = g.members.filter(id => id !== g.id);
    g.offsets = twins.map((id, i) => {
      const phase = ((g.id / model.n) + i / twins.length) * 2 * Math.PI;
      const length = mix(REPEAT_OFFSET_MIN, REPEAT_OFFSET_MAX, id / (model.n - 1));
      return [Math.cos(phase) * length, Math.sin(phase) * length];
    });
  }
  fit.centers.forEach((center, label) => {
    const cluster = groups.filter(g => g.label === label)
      .sort((a,b) => model.D[a.id][center] - model.D[b.id][center] || a.id-b.id);
    const centerX = CANVAS / 2 + (label - (fit.centers.length - 1)/2) * (CROP + GAP);
    const rows = [];
    for (const g of cluster) {
      let row = rows.at(-1);
      if (!row || row.length >= COLUMN_WIDTH || row[0].members.length > 1 || g.members.length > 1) {
        row = []; rows.push(row);
      }
      row.push(g);
    }
    let top = BAND_Y0;
    for (const row of rows) {
      const r = Math.max(...row.map(g => g.radius));
      row.forEach((g, j) => {
        g.endX = centerX + (j - (row.length - 1)/2) * DOT_SPACING; g.endY = top + r;
      });
      top += 2*r + ROW_GAP;
    }
  });
  groups.sort((a,b)=>a.depth-b.depth);
  return {groups,space};
}

const line=(x,y,text,size,color=PALETTE.text,weight=400,anchor='middle')=>
  `<text x="${x}" y="${y}" text-anchor="${anchor}" font-family="${FONT_FAMILY}" font-weight="${weight}" font-size="${size}" fill="${color}" style="font-feature-settings:'tnum'">${text}</text>`;

function chosenDetail(assets) {
  // The detail and the portrait come from the same approved final photograph.
  const [x,y,w,h]=DETAIL_VIEWBOX;
  const left=(CANVAS-PORTRAIT_SIZE)/2;
  const sx=left+PORTRAIT_SIZE*x/1200, sy=PORTRAIT_Y+PORTRAIT_SIZE*y/1200;
  const side=w*PORTRAIT_SIZE/1200;
  return `<rect x="${sx}" y="${sy}" width="${side}" height="${side}" fill="none" stroke="${COLORS[0]}" stroke-width="1.5"/>
    <path d="M${sx+side} ${sy+side/2} L${DETAIL_X} ${DETAIL_Y+DETAIL_SIZE/2}" fill="none" stroke="${COLORS[0]}" stroke-dasharray="3 4"/>
    <svg x="${DETAIL_X}" y="${DETAIL_Y}" width="${DETAIL_SIZE}" height="${DETAIL_SIZE}" viewBox="${x} ${y} ${w} ${h}" overflow="hidden">
      <image width="1200" height="1200" xlink:href="${assets.portrait}"/>
    </svg>
    <rect x="${DETAIL_X}" y="${DETAIL_Y}" width="${DETAIL_SIZE}" height="${DETAIL_SIZE}" fill="none" stroke="${COLORS[0]}" stroke-width="1.5"/>`;
}

export function makeShortScene(model, projection, assets) {
  const fit=checkedShortFit(model), {groups,space}=prepareSignals(model,projection,fit);
  const portrait=introPoster(assets), triptych=makeShortPoster(fit.centers,assets);
  const blank=`<rect width="${CANVAS}" height="${CANVAS}" fill="${PALETTE.background}"/>
    <image x="${MARK_X}" y="${MARK_Y}" width="${MARK_SIZE}" height="${MARK_SIZE}" xlink:href="${assets.mark}"/>`;
  const chart=blank+line(48,119,'I made '+model.n+' versions.',38,PALETTE.text,500,'start')
    +line(48,153,'I compared the pixels at two avatar sizes: 96 and 48 px.',21,'#BAC4C4',400,'start')+space.backdrop;
  const resultRows=fit.centers.map((_,j)=>{
    const x=CANVAS/2+(j-(fit.centers.length-1)/2)*(CROP+GAP);
    return `<rect x="${x-CROP/2}" y="${CROP_Y+CROP}" width="${CROP}" height="3" fill="${COLORS[j]}"/>`
      +line(x,COUNT_Y,fit.counts[j],COUNT_SIZE,COLORS[j],500)+line(x,COUNT_Y+28,RESULT_NAMES[j],18,'#D6DCDA');
  }).join('');
  const dot=(x,y,r)=>`<circle cx="${fixed(x)}" cy="${fixed(y)}" r="${fixed(r)}"/>`;
  function pointLayer(t) {
    const merge=ease(t,T_MERGE,T_MERGED), slide=ease(t,T_SLIDE,T_SLID);
    return groups.map(g=>{
      const x=mix(g.x,g.endX,slide), y=mix(g.y,g.endY,slide);
      let dots=dot(x,y,DOT_R*Math.sqrt(1+merge*g.offsets.length));
      if (merge<1) for (const [dx,dy] of g.offsets) {
        dots+=dot(x+dx*(1-merge),y+dy*(1-merge),DOT_R*Math.sqrt(1-merge));
      }
      if (fit.centers.includes(g.id) && t<T_SLIDE) {
        dots+=`<circle cx="${fixed(x)}" cy="${fixed(y)}" r="${fixed(g.radius+5)}" fill="none" stroke="${COLORS[g.label]}" stroke-width="1.6"/>`;
      }
      return `<g fill="${COLORS[g.label]}">${dots}</g>`;
    }).join('');
  }
  function foreground(t) {
    let chapter, scene='';
    if (t<T_CLOSEUPS) {
      chapter=0;
      scene=line(CANVAS/2,INTRO_TITLE_Y,'What do I do in GTM?',INTRO_TITLE_SIZE,PALETTE.text,500)
        +line(CANVAS/2,INTRO_SUB_Y,'I test a lot of things.',INTRO_SUB_SIZE,COLORS[0]);
    } else if (t<T_DOTS_IN) {
      chapter=1;
      scene=line(CANVAS/2,INTRO_TITLE_Y,'Even where I put the little orange buddy',32)
        +line(CANVAS/2,INTRO_TITLE_Y+43,'on my shoulder.',32);
    } else if (t<T_PICK) {
      const inSpace=t<T_SLIDE;
      chapter=inSpace ? 2 : 1;
      scene=`<g opacity="${fixed(ease(t,T_DOTS_IN,T_DOTS_FULL))}">${pointLayer(t)}</g>`;
      if (inSpace) {
        const merged=t>=T_MERGED;
        const caption=merged ? model.unique.length+' distinct pixel patterns.' : 'One dot for each export.';
        scene+=line(CANVAS/2,TEXT_Y,caption,30,PALETTE.text,500);
        scene+=line(CANVAS/2,TEXT_Y+34,merged?'Each color is one group of similar designs.':'Matching pixel patterns merge.',21,'#BEC7C8');
      } else {
        scene+=`<g opacity="${fixed(ease(t,T_COUNTS,T_COUNTS+.25))}">${resultRows}
          ${line(CANVAS/2,TEXT_Y,'These are the three I’d test with people.',30,PALETTE.text,500)}
          ${line(CANVAS/2,TEXT_Y+34,'The counts show how many designs each one represents.',20,'#BEC7C8')}</g>`;
      }
    } else {
      chapter=3;
      scene=t<T_TASTE
        ? line(CANVAS/2,INTRO_TITLE_Y,'My pick? The one slipping off my shoulder.',32,PALETTE.text,500)
          +line(CANVAS/2,INTRO_SUB_Y,'I moved his hip 18 px and tilted him 7°.',23,'#BEC7C8')
        : line(CANVAS/2,INTRO_TITLE_Y,'Pixel distance isn’t taste.',INTRO_TITLE_SIZE,PALETTE.text,500);
    }
    if (t>0) scene+=`<rect x="0" y="${CANVAS-PROGRESS_HEIGHT}" width="${fixed(CANVAS*ease(t,0,DURATION-1/FPS))}" height="${PROGRESS_HEIGHT}" fill="${PALETTE.mark}"/>`;
    return {chapter,scene};
  }
  return {backgrounds:[portrait,triptych,chart,portrait+chosenDetail(assets)],foreground};
}
