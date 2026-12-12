export const CANVAS = 800, PHONE = 400;
export const CROP = 224, GAP = 16, CROP_Y = 104, BORDER = 1;
export const MARK_X = 42, MARK_Y = 40, MARK_SIZE = 28, PROGRESS_HEIGHT = 4;
export const DOT_R = 4, BAND_Y0 = 440, BAND_Y1 = 620;
export const REPEAT_OFFSET_MIN = 6, REPEAT_OFFSET_MAX = 10;
export const TEXT_Y = 700, COUNT_Y = 380, TEXT_SIZE = 24, COUNT_SIZE = 44;
export const FPS = 12, DURATION = 18.2;
export const T_CLOSEUPS = 3.5, T_DOTS_IN = 3.5, T_DOTS_FULL = 3.75;
export const T_MERGE = 6, T_MERGED = 6.5, T_TEXT_FADE = 10.5, T_TEXT_OUT = 10.75;
export const T_SLIDE = 10.75, T_SLID = 11+1/3, T_COUNTS = 11, T_TASTE = 15.6;
const T_COUNTS_FULL = 11.5, T_TASTE_FULL = 15.9;
const T_CHOICE = T_SLID, T_CHOICE_FULL = 11.6, T_CHOICE_FADE = 15.35;
const PORTRAIT_SIZE = 320, PORTRAIT_Y = 102;
const INTRO_TITLE_Y = 527, INTRO_TITLE_SIZE = 36, INTRO_SUB_Y = 572, INTRO_SUB_SIZE = 26;
const DETAIL_Y = TEXT_Y + 38, DETAIL_SIZE = 22;
const MAP_X = 72, DETAIL_X = 466, MAP_Y = 396, MAP_W = 273, MAP_H = 219;
const MAP_PAD = 11, DETAIL_MAG = 8, CHART_TITLE_Y = 370, AXIS_SIZE = 15;
const COLUMN_WIDTH = 3, DOT_SPACING = 14, ROW_GAP = 6;
const ARROW_WIDTH = 20, ARROW_HEAD = 6, ARROW_GAP = 8, ARROW_STROKE = 1.7;
// Shaped widths of the two text runs in Helvetica Neue Regular, in ems.
const LEAD_EM = 114.24 / 24, TRAIL_EM = 192.936 / 24;
export const FONT_FAMILY = 'Helvetica Neue', NUMBER_STYLE = 'tabular-nums';
export const PALETTE = {
  background:'#252729', text:'#F2F1ED', secondaryOpacity:0.55,
  mark:'#C45B20', counts:'#E07530', hairline:'#393A3C'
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
    <g font-family="${FONT_FAMILY}" text-anchor="middle" fill="${PALETTE.text}">
      <text x="${CANVAS/2}" y="${INTRO_TITLE_Y}" font-size="${INTRO_TITLE_SIZE}">How I pick what to A/B test in GTM</text>
      <text x="${CANVAS/2}" y="${INTRO_SUB_Y}" font-size="${INTRO_SUB_SIZE}" opacity="${PALETTE.secondaryOpacity}">This time, a tiny add-on to my profile photo.</text>
    </g>`;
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
    return {id, members, label:fit.labels[id], xy:projection.xyz[i].slice(0, 2),
      radius:DOT_R * Math.sqrt(members.length)};
  });
  const members = groups.flatMap(g => g.members);
  if (members.length !== model.n || new Set(members).size !== model.n) throw Error('Incomplete signal partition.');
  // Both panels use the same isotropic projection. The inset changes only
  // the scale and origin; it never participates in the medoid fit or counts.
  const xs=groups.map(g=>g.xy[0]), ys=groups.map(g=>g.xy[1]);
  const xmin=Math.min(...xs), xmax=Math.max(...xs), ymin=Math.min(...ys), ymax=Math.max(...ys);
  const scale=Math.min((MAP_W-2*MAP_PAD)/(xmax-xmin),(MAP_H-2*MAP_PAD)/(ymax-ymin));
  const focusId=fit.centers[fit.counts.indexOf(Math.max(...fit.counts))];
  const focus=groups.find(g=>g.id===focusId);
  const overview=plotTransform(MAP_X,[(xmin+xmax)/2,(ymin+ymax)/2],scale);
  const detail=plotTransform(DETAIL_X,focus.xy,scale*DETAIL_MAG);
  for (const g of groups) {
    [g.x,g.y]=overview.project(...g.xy);
    [g.detailX,g.detailY]=detail.project(...g.xy);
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
  return {groups,overview,detail,focus};
}

function plotTransform(left,center,scale) {
  const project=(x,y)=>[left+MAP_W/2+(x-center[0])*scale,MAP_Y+MAP_H/2-(y-center[1])*scale];
  return {left,project,center,scale};
}

function chartFrame(plot, contours, isDetail) {
  const {left,center,scale,project}=plot;
  const right=left+MAP_W, bottom=MAP_Y+MAP_H;
  const clip=isDetail?'clip-density-detail':'clip-density-plane';
  const step=isDetail?.1:1;
  const title=isDetail?'Detail ×'+DETAIL_MAG:'Signal space';
  let svg=`<defs><clipPath id="${clip}"><rect x="${left}" y="${MAP_Y}" width="${MAP_W}" height="${MAP_H}"/></clipPath></defs>
    <g font-family="${FONT_FAMILY}" fill="${PALETTE.text}">
    <text x="${left}" y="${CHART_TITLE_Y}" font-size="21" font-weight="500">${title}</text>`;
  for (const axis of [0,1]) {
    const extent=(axis===0?MAP_W:MAP_H)/(2*scale);
    const lo=Math.ceil((center[axis]-extent)/step), hi=Math.floor((center[axis]+extent)/step);
    for (let tick=lo;tick<=hi;tick++) {
      const value=tick*step, [x,y]=project(value,value);
      const path=axis===0?`M${fixed(x)} ${MAP_Y}V${bottom}`:`M${left} ${fixed(y)}H${right}`;
      svg+=`<path d="${path}" fill="none" stroke="${PALETTE.text}" opacity="${tick===0?.52:.16}" stroke-width="${tick===0?1.4:1}"/>`;
      if (isDetail && tick%2) continue;
      const label=isDetail?value.toFixed(1):String(tick);
      const attrs=axis===0?`x="${x}" y="${bottom+19}" text-anchor="middle"`:
        `x="${left-7}" y="${y+4}" text-anchor="end"`;
      svg+=`<text ${attrs} font-size="${AXIS_SIZE}" opacity=".72">${label}</text>`;
    }
  }
  svg+=`<rect x="${left}" y="${MAP_Y}" width="${MAP_W}" height="${MAP_H}" fill="none" stroke="${PALETTE.hairline}"/>`;
  if (!isDetail) {
    svg+=`<text x="${left+MAP_W/2}" y="${bottom+42}" text-anchor="middle" font-size="17">MDS 1</text>
      <text transform="translate(${left-43},${MAP_Y+MAP_H/2}) rotate(-90)" text-anchor="middle" font-size="17">MDS 2</text>`;
  }
  svg+=`<g clip-path="url(#${clip})" fill="none" stroke="${PALETTE.counts}" stroke-width="${isDetail?1.7:1.2}">`;
  for (const {level,points} of contours) {
    const line=points.map(([x,y],i)=>(i?'L':'M')+project(x,y).map(fixed).join(' ')).join('');
    svg+=`<path d="${line}" opacity="${fixed(.38+.45*level)}"/>`;
  }
  return svg+'</g></g>';
}

function plotBackdrop(layout,contours) {
  const w=MAP_W/DETAIL_MAG, h=MAP_H/DETAIL_MAG, x=layout.focus.x-w/2, y=layout.focus.y-h/2;
  const callout=`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${PALETTE.mark}" fill-opacity=".09" stroke="${PALETTE.counts}" stroke-width="1.5"/>
    <path d="M${x+w} ${y} L${DETAIL_X-17} ${MAP_Y+6} H${DETAIL_X}" fill="none" stroke="${PALETTE.counts}" stroke-dasharray="3 5" opacity=".65"/>`;
  return chartFrame(layout.overview,contours,false)+callout+chartFrame(layout.detail,contours,true);
}

function signalCaption(model) {
  const left = model.n + ' exports', right = model.unique.length + ' distinct signals';
  const x = CANVAS/2 + (LEAD_EM - TRAIL_EM)*TEXT_SIZE/2;
  const x0=x-ARROW_WIDTH/2, x1=x+ARROW_WIDTH/2, y=TEXT_Y - TEXT_SIZE*.32;
  return `<g aria-label="${left} → ${right}">
    <text x="${x0-ARROW_GAP}" y="${TEXT_Y}" text-anchor="end">${left}</text>
    <path d="M${x0} ${y}H${x1} M${x1-ARROW_HEAD} ${y-ARROW_HEAD}L${x1} ${y}l-${ARROW_HEAD} ${ARROW_HEAD}"
      fill="none" stroke="${PALETTE.text}" stroke-width="${ARROW_STROKE}" stroke-linejoin="round"/>
    <text x="${x1+ARROW_GAP}" y="${TEXT_Y}">${right}</text></g>`;
}

export function makeShortScene(model, projection, assets) {
  const fit = checkedShortFit(model), layout = prepareSignals(model, projection, fit), {groups}=layout;
  const caption = signalCaption(model), background = makeShortPoster(fit.centers, assets);
  const dot = (x,y,r) => `<circle cx="${fixed(x)}" cy="${fixed(y)}" r="${fixed(r)}"/>`;
  const detailClip=`<defs><clipPath id="detail-points"><rect x="${DETAIL_X}" y="${MAP_Y}" width="${MAP_W}" height="${MAP_H}"/></clipPath></defs>`;
  function markers(g,x,y,merge,offsetScale) {
    let markup=dot(x,y,DOT_R*Math.sqrt(1+merge*g.offsets.length));
    if (merge<1) for (const [dx,dy] of g.offsets) {
      markup+=dot(x+dx*(1-merge)*offsetScale,y+dy*(1-merge)*offsetScale,DOT_R*Math.sqrt(1-merge));
    }
    return markup;
  }
  function foreground(t) {
    const scene = [];
    if (t >= T_DOTS_IN) {
      const opacity = ease(t,T_DOTS_IN,T_DOTS_FULL), merge = ease(t,T_MERGE,T_MERGED);
      const slide = ease(t,T_SLIDE,T_SLID);
      scene.push(`<g fill="${PALETTE.text}" opacity="${fixed(opacity)}">`);
      for (const g of groups) {
        const x = mix(g.x,g.endX,slide), y = mix(g.y,g.endY,slide);
        scene.push(markers(g,x,y,merge,1));
      }
      if (t<T_SLIDE) {
        scene.push(detailClip,'<g clip-path="url(#detail-points)">');
        for (const g of groups) scene.push(markers(g,g.detailX,g.detailY,merge,DETAIL_MAG));
        scene.push('</g>');
      }
      scene.push('</g>');
      scene.push(`<g font-family="${FONT_FAMILY}" font-size="${TEXT_SIZE}" font-variant-numeric="${NUMBER_STYLE}" style="font-feature-settings:'tnum'" fill="${PALETTE.text}">`);
      if (t < T_TEXT_OUT) {
        scene.push(`<g opacity="${fixed(opacity * (1-ease(t,T_TEXT_FADE,T_TEXT_OUT)))}">${caption}
          <text x="${CANVAS/2}" y="${DETAIL_Y}" font-size="${DETAIL_SIZE}" text-anchor="middle" opacity="${PALETTE.secondaryOpacity}">I compared the same crop in 96 px and 48 px avatars.</text></g>`);
      }
      if (t >= T_COUNTS) {
        scene.push(`<g text-anchor="middle" fill="${PALETTE.counts}" font-size="${COUNT_SIZE}" opacity="${fixed(ease(t,T_COUNTS,T_COUNTS_FULL))}">`);
        fit.counts.forEach((n,j) => {
          const x = CANVAS/2 + (j - (fit.counts.length-1)/2)*(CROP+GAP);
          scene.push(`<text x="${x}" y="${COUNT_Y}">${n}</text>`);
        });
        scene.push('</g>');
      }
      if (t >= T_CHOICE && t < T_TASTE) {
        const opacity = ease(t,T_CHOICE,T_CHOICE_FULL) * (1-ease(t,T_CHOICE_FADE,T_TASTE));
        scene.push(`<text x="${CANVAS/2}" y="${TEXT_Y}" text-anchor="middle" opacity="${fixed(opacity)}">These are the three I’d test with people.</text>`);
      }
      if (t >= T_TASTE) {
        scene.push(`<text x="${CANVAS/2}" y="${TEXT_Y}" text-anchor="middle" opacity="${fixed(ease(t,T_TASTE,T_TASTE_FULL))}">Pixel distance isn’t taste.</text>`);
      }
      scene.push('</g>');
    }
    if (t > 0) scene.push(`<rect x="0" y="${CANVAS-PROGRESS_HEIGHT}" width="${fixed(CANVAS*ease(t,0,DURATION-1/FPS))}" height="${PROGRESS_HEIGHT}" fill="${PALETTE.mark}"/>`);
    return {chapter:t < T_CLOSEUPS ? 0 : t < T_SLIDE ? 1 : 2,scene:scene.join('')};
  }
  return {backgrounds:[introPoster(assets),background+plotBackdrop(layout,projection.contours),background],foreground};
}
