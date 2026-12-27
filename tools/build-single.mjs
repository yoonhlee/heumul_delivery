// 파일 하나짜리 게임을 만든다: node tools/build-single.mjs [out=dist/heumul-delivery.html]
// 서버 없이 더블클릭으로 열 수 있다. esbuild가 있어야 한다 (npm i --no-save esbuild).
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises'; import { dirname, resolve } from 'node:path'; import { fileURLToPath } from 'node:url'; import { createRequire } from 'node:module';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..'), out = resolve(root, process.argv[2] || 'dist/heumul-delivery.html');
const need = createRequire(process.env.ESBUILD_FROM ? resolve(process.env.ESBUILD_FROM, 'x.js') : import.meta.url); let esbuild; try { esbuild = need('esbuild'); } catch { console.error('esbuild가 없어요. npm i --no-save esbuild 를 먼저 실행해 주세요.'); process.exit(1); }
const b64 = async (p) => (await readFile(resolve(root, p))).toString('base64');
const js = (await esbuild.build({ entryPoints: [resolve(root, 'src/main.js')], bundle: true, minify: true, format: 'esm', target: 'es2022', write: false, legalComments: 'none', define: { 'import.meta.url': '"file:///x/src/audio/sound.js"' } })).outputFiles[0].text;
let css = await readFile(resolve(root, 'src/ui/style.css'), 'utf8'); for (const [, f] of [...css.matchAll(/url\(\.\.\/\.\.\/(assets\/[^)]+)\)/g)]) css = css.replaceAll(`url(../../${f})`, `url(data:${f.endsWith('.jpg') ? 'image/jpeg' : 'font/woff2'};base64,${await b64(f)})`);
const snd = {}; for (const f of await readdir(resolve(root, 'assets/sound'))) if (f.endsWith('.mp3')) snd[f.slice(0, -4)] = await b64('assets/sound/' + f);
const css2 = await readFile(resolve(root, 'src/race/race.css'), 'utf8');
const safe = (s) => s.replace(/<\/(script)/gi, '<\\/$1'); let html = await readFile(resolve(root, 'index.html'), 'utf8');
const put = (a, b) => { if (!html.includes(a)) throw new Error('index.html에 없음: ' + a); html = html.replace(a, () => b); };
put('<link rel="stylesheet" href="src/ui/style.css">', `<style>${css}\n${css2}</style>`); put('<link rel="stylesheet" href="src/race/race.css">\n', ''); put('<script type="module" src="src/main.js"></script>', `<script>globalThis.__SOUNDS=${JSON.stringify(snd)}</script>\n<script type="module">${safe(js)}</script>`);
await mkdir(dirname(out), { recursive: true }); await writeFile(out, html); console.log(out, (html.length / 1e6).toFixed(1) + 'MB');
