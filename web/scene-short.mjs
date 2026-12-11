export const CANVAS = 800, PHONE = 400;
export const CROP = 224, GAP = 16, CROP_Y = 104, BORDER = 1;
export const MARK_X = 42, MARK_Y = 40, MARK_SIZE = 28, PROGRESS_HEIGHT = 4;
export const DOT_R = 4, BAND_Y0 = 440, BAND_Y1 = 620;
export const REPEAT_OFFSET_MIN = 6, REPEAT_OFFSET_MAX = 10;
export const TEXT_Y = 700, COUNT_Y = 380, TEXT_SIZE = 24, COUNT_SIZE = 44;
export const FPS = 12, DURATION = 8;
export const T_DOTS_IN = 2, T_DOTS_FULL = 2.5;
export const T_MERGE = 3, T_MERGED = 4, T_TEXT_FADE = 4.8, T_TEXT_OUT = 5;
export const T_SLIDE = 5, T_SLID = 6.2, T_COUNTS = 5.6, T_TASTE = 6.5;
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
