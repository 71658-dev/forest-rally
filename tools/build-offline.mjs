// 把 src/ 的程式、3D 程式庫、素材與字型包成單一 HTML，點兩下就能離線玩。
import { build } from 'esbuild';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const bench = process.argv.includes('--bench'); // 測速頁：和 Unity 試做跑同一段路，見 tools/bench-page.js
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const at = (...p) => path.join(root, ...p);
const text = (...p) => readFile(at(...p), 'utf8');
const b64 = async (...p) => (await readFile(at(...p))).toString('base64');
const swap = (s, from, to) => { if (!s.includes(from)) throw new Error('index.html 找不到：' + from); return s.replace(from, () => to); };

// 1. 程式：讀檔的地方改成向 OFF（內嵌素材）拿
const source = async f => { let s = await readFile(f, 'utf8'); if (bench && f.endsWith('game.js')) s = swap(s, 'if (opt.q === undefined)', "Object.assign(opt, { stage: 'forest', time: 'dusk', assist: '1', cam: 0, q: '0' }); if (opt.q === undefined)") + await text('tools/bench-page.js'); return s; };
const embed = {
  name: 'embed',
  setup(b) {
    b.onLoad({ filter: /[\\/]src[\\/][^\\/]+\.js$/ }, async a => ({
      loader: 'js',
      contents: (await source(a.path)).replaceAll('fetch(', 'OFF.fetch(').replaceAll('i.src = u;', 'i.src = OFF.url(u);').replaceAll('ld.load(u)', 'ld.load(OFF.url(u))')
    }));
  }
};
const out = await build({ entryPoints: [at('src/game.js')], bundle: true, minify: true, write: false, format: 'iife', target: 'es2021', charset: 'utf8', legalComments: 'inline', plugins: [embed] });
const code = out.outputFiles[0].text.replaceAll('</script', '<\\/script');

// 2. 字型
let faces = '';
for (const [family, file, weights] of [['Noto Sans TC', 'noto-sans-tc', [400, 700, 900]], ['Saira Condensed', 'saira-condensed', [500, 700, 800, 900]]])
  for (const w of weights) faces += `@font-face{font-family:'${family}';font-weight:${w};src:url(data:font/woff2;base64,${await b64('offline/fonts', `${file}-${w}.woff2`)})}`;

// 3. 素材
const FINE = /^(near2?(_n)?\.(webp|json)|(trees2?|cards|shrubs)(_n)?\.webp|carpaint(_n)?\.webp|people(_n)?\.(webp|json))$/; // 只有精細畫質才用到
let data = '';
for (const f of (await readdir(at('src'))).sort()) {
  if (bench && FINE.test(f)) continue;
  if (/\.(webp|mp3)$/.test(f) && f !== 'load.webp' && !f.endsWith('_0.webp')) data += `<script type="text/plain" data-f="${f}">${await b64('src', f)}</script>\n`;
  if (f.endsWith('.json')) { const t = await text('src', f); if (t.includes('</')) throw new Error(f + ' 含有 </'); data += `<script type="text/plain" data-f="${f}">${t}</script>\n`; }
}
const helper = `<script>
const OFF={u:{},s(n){const e=document.querySelector('script[data-f="'+n+'"]');if(!e)throw new Error('missing '+n);return e.textContent},
 b(n){const b=atob(OFF.s(n)),a=new Uint8Array(b.length);for(let i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return a},
 url(n){return OFF.u[n]||=URL.createObjectURL(new Blob([OFF.b(n)],{type:'image/webp'}))},
 async fetch(n){return n.endsWith('.webp')?new Response(OFF.b(n),{headers:{'content-type':'image/webp'}}):new Response(n.endsWith('.mp3')?OFF.b(n):OFF.s(n))}};
</script>
`;

// 4. 授權聲明視窗
const notes = [['觀眾模型：Microsoft Rocketbox', 'microsoft-rocketbox'], ['3D 程式庫：three.js', 'three'], ['字型：Noto Sans TC', 'noto-sans-tc'], ['字型：Saira Condensed', 'saira-condensed']];
let legal = ''; for (const [t, f] of notes) legal += `${t}\n\n${await text('licenses', f + '.txt')}\n\n`;
legal = (legal + '地面、植物與岩石素材：Poly Haven（CC0）；天空、遠山、林地與部分植物：以 Gemini 生成；引擎聲：TheLittleCrow 於 Freesound 的實錄（CC0）').replaceAll('&', '&amp;').replaceAll('<', '&lt;');
const dialog = `<dialog id="licd" style="max-width:min(720px,92vw);max-height:86vh;overflow:auto;background:#10234a;color:#f6f4ee;border:0;padding:20px;touch-action:pan-y"><button id="licx" style="background:#ff5a1f;color:#1a0d06;padding:0 18px">關閉</button><pre style="white-space:pre-wrap;font:13px/1.5 monospace">${legal}</pre></dialog>
<script>{const d=document.getElementById("licd");document.getElementById("lic").onclick=e=>{e.preventDefault();d.showModal()};document.getElementById("licx").onclick=()=>d.close()}</script>
`;

// 5. 組合
let html = (await text('src/index.html')).replaceAll('\r\n', '\n');
html = html.replace(/<link rel="stylesheet"[^>]*>/, () => `<style>${faces}</style>`).replace(/<meta name="claude:search"[^>]*>\n/, '').replace(/<script type="importmap">.*?<\/script>\n/s, '');
html = html.replace(/<link rel="(manifest|icon|apple-touch-icon)"[^>]*>\n/g, ''); // 只有網站能安裝到主畫面
html = html.replace(/<!-- Everything that is needed[^\n]*\n(<link rel="modulepreload"[^\n]*\n)+<script>window\.early[^\n]*\n/, () => ''); // 素材已內嵌，不必先抓
html = swap(html, '（<a href="LICENSE-rocketbox.txt" style="color:inherit">MIT 授權</a>）', '（MIT）<br><a href="#" id="lic" style="color:inherit">授權聲明</a>');
html = swap(html, 'src="load.webp"', `src="data:image/webp;base64,${await b64('src', 'load.webp')}"`);
html = swap(html, '<script type="module" src="game.js"></script>\n', dialog + data + helper);
html = swap(html, '</body>', `<script>${code}</script>\n</body>`);
await mkdir(at('dist'), { recursive: true });
const file = at('dist', bench ? '林道拉力賽_網頁版測速.html' : '林道拉力賽_離線版.html');
await writeFile(file, html);
console.log(`${file}  ${(Buffer.byteLength(html) / 1e6).toFixed(1)} MB`);
