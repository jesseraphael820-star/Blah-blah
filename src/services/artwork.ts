/** Small original SVG compositions used as sample pictures and in the Photos gallery. */
const svg = (defs: string, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800" width="1200" height="800"><defs>${defs}</defs>${body}</svg>`;
const lin = (id: string, stops: [number, string, number?][], a = 'x1="0" y1="0" x2="1" y2="1"') =>
  `<linearGradient id="${id}" ${a}>${stops.map(([o, c, p]) => `<stop offset="${o}" stop-color="${c}"${p === undefined ? '' : ` stop-opacity="${p}"`}/>`).join('')}</linearGradient>`;
const rad = (id: string, stops: [number, string, number?][], a = '') =>
  `<radialGradient id="${id}" ${a}>${stops.map(([o, c, p]) => `<stop offset="${o}" stop-color="${c}"${p === undefined ? '' : ` stop-opacity="${p}"`}/>`).join('')}</radialGradient>`;

function auroraRibbons(): string {
  const lines = Array.from({ length: 46 }, (_, i) => {
    const t = i / 45;
    const y = (k: number) => 400 + Math.sin(k * 1.9 + t * 2.2) * 190 + (t - 0.5) * 220 * Math.cos(k * 1.4);
    return `<path d="M-40 ${y(0).toFixed(1)} C 280 ${y(1).toFixed(1)} 640 ${y(2).toFixed(1)} 1240 ${y(3).toFixed(1)}" stroke="url(#r)" stroke-width="${(1 + 9 * t * (1 - t)).toFixed(1)}" fill="none" opacity="${(0.16 + 0.4 * Math.sin(Math.PI * t)).toFixed(2)}"/>`;
  }).join('');
  return svg(lin('b', [[0, '#0a0f2b'], [1, '#04161f']]) + lin('r', [[0, '#7b5cff'], [0.45, '#38b6ff'], [0.75, '#36d6d0'], [1, '#b8fff2']], 'x1="0" y1="0" x2="1" y2="0"'),
    `<rect width="1200" height="800" fill="url(#b)"/>${lines}`);
}
function solarHorizon(): string {
  const bands = Array.from({ length: 9 }, (_, i) => `<rect x="0" y="${470 + i * i * 4.2 + i * 6}" width="1200" height="${3 + i * 3.6}" fill="#1c0716" opacity=".82"/>`).join('');
  return svg(lin('s', [[0, '#210a2b'], [0.55, '#b02a52'], [1, '#ff9a4d']], 'x1="0" y1="0" x2="0" y2="1"') + lin('d', [[0, '#ffe2a0'], [1, '#ff6b4a']], 'x1="0" y1="0" x2="0" y2="1"') + rad('g', [[0, '#ffb870', 0.75], [1, '#ff5a5a', 0]]),
    `<rect width="1200" height="800" fill="url(#s)"/><circle cx="600" cy="460" r="430" fill="url(#g)"/><circle cx="600" cy="460" r="210" fill="url(#d)"/>${bands}<path d="M0 690 L250 590 420 660 640 560 860 670 1010 600 1200 680V800H0Z" fill="#14040f"/>`);
}
function arcticBloom(): string {
  const petals = Array.from({ length: 18 }, (_, i) => `<path d="M600 640 C 480 470 500 240 600 130 C 700 240 720 470 600 640Z" transform="rotate(${-102 + i * 12} 600 700)" fill="url(#p)" stroke="#fff" stroke-opacity=".8" stroke-width="1.5"/>`).join('');
  return svg(lin('b', [[0, '#e6f1f9'], [1, '#bcd5e8']]) + lin('p', [[0, '#ffffff', 0.95], [1, '#8fb4d6', 0.55]], 'x1="0" y1="0" x2="1" y2="1"'), `<rect width="1200" height="800" fill="url(#b)"/>${petals}<circle cx="600" cy="700" r="60" fill="#fff" opacity=".85"/>`);
}
function strata(): string {
  const cols = ['#f3dcc0', '#e9b58d', '#d98468', '#b65a5b', '#7d3f56', '#472a47', '#241a33'];
  return svg(lin('b', [[0, '#fbf0de'], [1, '#f6d6b0']], 'x1="0" y1="0" x2="0" y2="1"'), `<rect width="1200" height="800" fill="url(#b)"/><circle cx="870" cy="210" r="86" fill="#e5674d"/>` +
    cols.map((c, i) => { const y = 300 + i * 74; const a = 60 - i * 4; const s = i % 2 ? -1 : 1; return `<path d="M0 ${y} C 300 ${y - a * s} 480 ${y + a * s} 720 ${y} S 1080 ${y - a * s} 1200 ${y + 20 * s} V800 H0Z" fill="${c}"/>`; }).join(''));
}
function orbits(): string {
  const rings = Array.from({ length: 9 }, (_, i) => `<ellipse cx="600" cy="400" rx="${120 + i * 56}" ry="${46 + i * 25}" transform="rotate(-18 600 400)" fill="none" stroke="#f1e6cf" stroke-opacity="${(0.75 - i * 0.07).toFixed(2)}" stroke-width="${i % 3 === 0 ? 2.4 : 1}"/><circle cx="${(600 + Math.cos(i * 1.7) * (120 + i * 56) * 0.95).toFixed(0)}" cy="${(400 + Math.sin(i * 1.7) * (46 + i * 25) - Math.cos(i * 1.7) * (120 + i * 56) * 0.3).toFixed(0)}" r="${5 + (i % 4) * 4}" fill="${['#ef7b45', '#5eb1bf', '#f1e6cf', '#cdedf6'][i % 4]}"/>`).join('');
  return svg(rad('b', [[0, '#1d3b4a'], [1, '#0a1720']]) + rad('s', [[0, '#ffe9c4'], [1, '#ef7b45']], 'cx=".35" cy=".3"'), `<rect width="1200" height="800" fill="url(#b)"/>${rings}<circle cx="600" cy="400" r="62" fill="url(#s)"/>`);
}
function tessellation(): string {
  const cols = ['#0f4c5c', '#e36414', '#fb8b24', '#9a031e', '#5f0f40', '#f4e3c1'];
  let out = '';
  for (let y = 0; y < 8; y++) for (let x = 0; x < 12; x++) {
    const h = (x * 7 + y * 13 + ((x * y) % 5) * 3) % 24, a = cols[h % 6], b = cols[(h * 5 + 2) % 6], X = x * 100, Y = y * 100;
    out += `<rect x="${X}" y="${Y}" width="100" height="100" fill="${a}"/>`;
    out += h % 4 === 0 ? `<path d="M${X} ${Y} A100 100 0 0 1 ${X + 100} ${Y + 100} L${X} ${Y + 100}Z" fill="${b}"/>` : h % 4 === 1 ? `<path d="M${X + 100} ${Y} A100 100 0 0 0 ${X} ${Y + 100} L${X + 100} ${Y + 100}Z" fill="${b}"/>` : h % 4 === 2 ? `<circle cx="${X + 50}" cy="${Y + 50}" r="34" fill="${b}"/>` : `<path d="M${X} ${Y}H${X + 100}L${X} ${Y + 100}Z" fill="${b}"/>`;
  }
  return svg('', out);
}
export const ARTWORK: { id: string; name: string; svg: () => string }[] = [
  { id: 'art-aurora', name: 'Aurora Glass.svg', svg: auroraRibbons },
  { id: 'art-solar', name: 'Solar Horizon.svg', svg: solarHorizon },
  { id: 'art-arctic', name: 'Arctic Bloom.svg', svg: arcticBloom },
  { id: 'art-strata', name: 'Strata.svg', svg: strata },
  { id: 'art-orbits', name: 'Orbits.svg', svg: orbits },
  { id: 'art-tiles', name: 'Tessellation.svg', svg: tessellation },
];
