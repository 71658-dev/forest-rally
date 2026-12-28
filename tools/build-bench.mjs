// 手機測速頁：把現在的遊戲和某個舊版放進同一個 HTML，跑同一段路比較。用法：npm run bench [舊版的 commit]
// 開車與計時在 bench-drive.js，畫面與順序在 bench-page.html。
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), at = (...p) => path.join(root, ...p), before = process.argv[2] || 'c151b1e'; // c151b1e：2026-12-28 兩輪提速（PR 46、47）之前
const swap = (s, from, to) => { if (!s.includes(from)) throw new Error('找不到：' + from); return s.replace(from, () => to); };
const old = at('dist/.old'); await rm(old, { recursive: true, force: true }); await mkdir(old, { recursive: true }); // 放在專案內，才找得到 three
execFileSync('tar', ['-x', '-C', old], { input: execFileSync('git', ['-C', root, 'archive', before, 'src'], { maxBuffer: 1 << 30 }) });
const drive = await readFile(at('tools/bench-drive.js'), 'utf8');
const wrap = s => { if (/<@--|<@\/script/.test(s)) throw new Error('記號重複'); return s.replaceAll('<!--', '<@--').replaceAll('</script', '<@/script'); };

const helper = `<script>
addEventListener('error',e=>{if(e.message)window.__bad||=e.message});addEventListener('unhandledrejection',e=>{window.__bad||=String(e.reason?.message||e.reason)});
const OFF={u:{},s(n){const e=parent.document.querySelector('script[data-f="'+n+'"]');if(!e)throw new Error('missing '+n);return e.textContent},
 b(n){const b=atob(OFF.s(n)),a=new Uint8Array(b.length);for(let i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return a},
 url(n){return OFF.u[n]||=URL.createObjectURL(new Blob([OFF.b(n)],{type:'image/webp'}))},
 async fetch(n){return n.endsWith('.webp')?new Response(OFF.b(n),{headers:{'content-type':'image/webp'}}):new Response(n.endsWith('.mp3')?OFF.b(n):OFF.s(n))}};
</script>
`;
async function page(src) {
  const embed = { name: 'embed', setup(b) { b.onLoad({ filter: /[\\/]src[\\/][^\\/]+\.js$/ }, async a => { let s = await readFile(a.path, 'utf8');
    if (a.path.endsWith('game.js')) s = swap(s, 'if (opt.q === undefined)', "Object.assign(opt, { stage: 'forest', time: 'dusk', assist: '1', cam: 0, q: '0' }); if (opt.q === undefined)") + drive;
    return { loader: 'js', contents: s.replaceAll('fetch(', 'OFF.fetch(').replaceAll('i.src = u;', 'i.src = OFF.url(u);').replaceAll('ld.load(u)', 'ld.load(OFF.url(u))') }; }); } };
  const out = await build({ entryPoints: [path.join(src, 'game.js')], bundle: true, minify: true, write: false, format: 'iife', target: 'es2021', charset: 'utf8', legalComments: 'none', plugins: [embed] });
  let html = (await readFile(path.join(src, 'index.html'), 'utf8')).replaceAll('\r\n', '\n');
  html = html.replace(/<link rel="stylesheet"[^>]*>/, '<style>/*FACES*/</style>').replace(/<meta name="claude:search"[^>]*>\n/, '').replace(/<script type="importmap">.*?<\/script>\n/s, '').replace(/<link rel="(manifest|icon|apple-touch-icon)"[^>]*>\n/g, '');
  html = html.replace(/<!-- Everything that is needed[^\n]*\n(<link rel="modulepreload"[^\n]*\n)+<script>window\.early[^\n]*\n/, '');
  html = swap(swap(html, 'src="load.webp"', ''), '<script type="module" src="game.js"></script>\n', helper);
  return wrap(swap(html, '</body>', `<script>${out.outputFiles[0].text.replaceAll('</script', '<\\/script')}</script>\n</body>`));
}

// 兩版共用的素材只放一份，所以內容必須相同
const FINE = /^(near2?(_n)?\.(webp|json)|(trees2?|cards|shrubs)(_n)?\.webp|carpaint(_n)?\.webp|people(_n)?\.(webp|json))$/, dirs = [at('src'), path.join(old, 'src')], seen = new Map(); let data = ''; // FINE：只有精細畫質才用到
for (const d of dirs) for (const f of (await readdir(d)).sort()) {
  if (FINE.test(f) || f === 'load.webp' || f.endsWith('_0.webp') || !/\.(webp|mp3|json)$/.test(f)) continue; const b = await readFile(path.join(d, f)); if (seen.has(f)) { if (!b.equals(seen.get(f))) throw new Error('兩版的素材不同：' + f); continue; }
  seen.set(f, b); if (f.endsWith('.json') && b.includes('</')) throw new Error(f + ' 含有 </'); data += `<script type="text/plain" data-f="${f}">${f.endsWith('.json') ? b.toString('utf8') : b.toString('base64')}</script>\n`;
}
let faces = '';
for (const [family, file, weights] of [['Noto Sans TC', 'noto-sans-tc', [400, 700, 900]], ['Saira Condensed', 'saira-condensed', [500, 700, 800, 900]]])
  for (const w of weights) faces += `@font-face{font-family:'${family}';font-weight:${w};src:url(data:font/woff2;base64,${(await readFile(at('offline/fonts', `${file}-${w}.woff2`))).toString('base64')})}`;
const [now, was] = await Promise.all(dirs.map(page)); for (const [n, t] of [['faces', faces], ['page-now', now], ['page-old', was]]) data += `<script type="text/plain" data-f="${n}">${t}</script>\n`;
let legal = '地面、植物與岩石素材：Poly Haven（CC0）；天空、遠山、林地與部分植物：以 Gemini 生成\n\n';
for (const [t, f] of [['觀眾模型：Microsoft Rocketbox', 'microsoft-rocketbox'], ['3D 程式庫：three.js', 'three'], ['字型：Noto Sans TC', 'noto-sans-tc'], ['字型：Saira Condensed', 'saira-condensed']]) legal += `${t}\n\n${await readFile(at('licenses', f + '.txt'), 'utf8')}\n\n`;

const html = swap(swap(await readFile(at('tools/bench-page.html'), 'utf8'), '{LEGAL}', legal.replaceAll('&', '&amp;').replaceAll('<', '&lt;')), '{DATA}', data), file = at('dist/林道拉力賽_手機測速.html');
await writeFile(file, html); await rm(old, { recursive: true, force: true });
console.log(`${file}  ${(Buffer.byteLength(html) / 1e6).toFixed(1)} MB`);
