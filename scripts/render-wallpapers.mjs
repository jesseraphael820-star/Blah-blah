/** Renders the original wallpaper shaders to public/wallpapers/*.webp using headless Chromium.
 *  usage: node scripts/render-wallpapers.mjs [id] [--w=2560] [--out=dir]
 *  Requires Playwright to be resolvable (it is only an authoring tool, not a project dependency). */
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { common, main, scenes } from './wallpaper-shaders.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const arg = (n, d) => process.argv.find((a) => a.startsWith(`--${n}=`))?.split('=')[1] ?? d;
const W = +arg('w', 2560), H = Math.round((W * 9) / 16), out = arg('out', 'public/wallpapers');
const only = process.argv.slice(2).find((a) => !a.startsWith('--'));
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
for (const id of Object.keys(scenes)) {
  if (only && only !== id) continue;
  const res = await page.evaluate(async ({ fs, W, H }) => {
    const T = 320, tile = Object.assign(document.createElement('canvas'), { width: T, height: T });
    const gl = tile.getContext('webgl2', { preserveDrawingBuffer: true });
    const mk = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
    const pr = gl.createProgram();
    gl.attachShader(pr, mk(gl.VERTEX_SHADER, '#version 300 es\nin vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'));
    gl.attachShader(pr, mk(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr); gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const l = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0);
    gl.uniform2f(gl.getUniformLocation(pr, 'uRes'), W, H); const uT = gl.getUniformLocation(pr, 'uTile');
    const cv = Object.assign(document.createElement('canvas'), { width: W, height: H }), c2 = cv.getContext('2d');
    for (let y = 0; y < H; y += T) for (let x = 0; x < W; x += T) {
      gl.uniform2f(uT, x, H - y - T); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.finish(); c2.drawImage(tile, x, y); }
    const th = Object.assign(document.createElement('canvas'), { width: 480, height: 270 }), t2 = th.getContext('2d');
    t2.imageSmoothingQuality = 'high'; t2.drawImage(cv, 0, 0, 480, 270);
    return [cv.toDataURL('image/webp', 0.86), th.toDataURL('image/webp', 0.82)];
  }, { fs: common + scenes[id] + main, W, H });
  const save = (n, d) => { const b = Buffer.from(d.split(',')[1], 'base64'); writeFileSync(`${out}/${n}.webp`, b); return `${n} ${(b.length / 1024).toFixed(0)}KB`; };
  console.log(save(id, res[0]), '|', save(`${id}-thumb`, res[1]));
}
await browser.close();
