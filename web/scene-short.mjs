// The opening shot places the three observed medoids in identical crop windows.
export function makeShortPoster(centers, assets) {
  const size = 224;
  const gap = 16;
  const top = 104;
  const left = (800 - 3 * size - 2 * gap) / 2;
  const tiles = centers.map((id, i) => {
    const x = left + i * (size + gap);
    return `<image x="${x}" y="${top}" width="${size}" height="${size}" xlink:href="${assets['crop-' + id + '.jpg']}"/>
      <rect x="${x + 0.5}" y="${top + 0.5}" width="${size - 1}" height="${size - 1}" fill="none" stroke="#393A3C"/>`;
  });
  return `<rect width="800" height="800" fill="#252729"/>
    <image x="42" y="40" width="28" height="28" xlink:href="${assets.mark}"/>
    ${tiles.join('')}`;
}
