// Prepare the chunked Vercel preview deploy from `dist/` (expo web export).
//
// Why: the preview is deployed by uploading small text files, so the JS
// bundle is split into 80k chunks that index.html fetches, joins and evals,
// and the Ionicons font is inlined as a data URI.
//
// IMPORTANT: the font asset reference in the bundle is a quoted absolute
// path ("/assets/.../Ionicons.<hash>.ttf"). The WHOLE quoted string must
// be replaced with the data URI. Replacing only the path portion leaves a
// leading "/" ("/data:font/ttf;base64,..."), which is an invalid URL —
// the font silently fails to load and every icon renders broken.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const dist = path.join(root, 'dist');
const out = path.join(root, 'deploy-web');

function findFile(dir, pred) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const hit = findFile(p, pred);
      if (hit) return hit;
    } else if (pred(entry.name)) return p;
  }
  return null;
}

const bundlePath = findFile(dist, (n) => n.endsWith('.js'));
const fontPath = findFile(dist, (n) => n.endsWith('.ttf'));
if (!bundlePath || !fontPath) {
  throw new Error('Run `npx expo export --platform web` first (dist/ incomplete).');
}

let bundle = fs.readFileSync(bundlePath, 'utf8');
const fontUri =
  'data:font/ttf;base64,' + fs.readFileSync(fontPath).toString('base64');

// Replace the entire quoted asset path, including its leading slash.
const assetRef = /"\/assets\/[^"]+\.ttf"/g;
const matches = bundle.match(assetRef) || [];
if (matches.length === 0) {
  throw new Error('Ionicons font reference not found in bundle; refusing to deploy.');
}
bundle = bundle.replace(assetRef, JSON.stringify(fontUri));

if (bundle.includes('"/data:') || bundle.includes("'/data:")) {
  throw new Error('Font data URI has a leading slash; icons would break. Aborting.');
}
if (!bundle.includes('"data:font/ttf;base64,')) {
  throw new Error('Font was not inlined as a data URI. Aborting.');
}

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'chunks'), { recursive: true });

const CHUNK = 80000;
const parts = [];
for (let i = 0; i < bundle.length; i += CHUNK) parts.push(bundle.slice(i, i + CHUNK));
parts.forEach((part, i) => {
  fs.writeFileSync(
    path.join(out, 'chunks', String(i).padStart(2, '0') + '.txt'),
    part,
  );
});

const index = `<!doctype html><html lang="en"><head><meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover"/>
<title>Hisab</title>
<meta name="theme-color" content="#B9E62E"/>
<meta name="mobile-web-app-capable" content="yes"/>
<meta name="apple-mobile-web-app-capable" content="yes"/>
<meta name="apple-mobile-web-app-status-bar-style" content="default"/>
<meta name="apple-mobile-web-app-title" content="Hisab"/>
<link rel="icon" type="image/png" href="/icon-192.png"/>
<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png"/>
<link rel="manifest" href="/manifest.webmanifest"/>
<style id="expo-reset">html,body{height:100%}body{overflow:hidden}#root{display:flex;height:100%;flex:1}
html,body,#root{touch-action:pan-x pan-y;-webkit-text-size-adjust:100%;text-size-adjust:100%;overscroll-behavior:none}
input,textarea,select{font-size:16px !important}</style>
</head><body><noscript>You need to enable JavaScript to run this app.</noscript>
<div id="root"></div>
<script>
// Zoom lock (Muzammil: the app must not zoom in or out on the web).
// Installed before the bundle loads; src/webZoomLock.ts repeats it at
// runtime so the lock holds however the bundle is served.
(function(){var p=function(e){e.preventDefault()};['gesturestart','gesturechange','gestureend'].forEach(function(t){document.addEventListener(t,p,{passive:false})});document.addEventListener('touchmove',function(e){if(e.touches&&e.touches.length>1)e.preventDefault()},{passive:false});document.addEventListener('dblclick',p,{passive:false});window.addEventListener('wheel',function(e){if(e.ctrlKey||e.metaKey)e.preventDefault()},{passive:false});window.addEventListener('keydown',function(e){if((e.ctrlKey||e.metaKey)&&['+','-','=','0'].indexOf(e.key)>-1)e.preventDefault()});})();
</script>
<script>
(async()=>{const n=${parts.length};const parts=await Promise.all(Array.from({length:n},(_,i)=>fetch('chunks/'+String(i).padStart(2,'0')+'.txt').then(r=>r.text())));eval(parts.join(''));})();
</script></body></html>
`;
if (
  !index.includes('maximum-scale=1') ||
  !index.includes('user-scalable=no') ||
  !index.includes('touch-action:pan-x pan-y')
) {
  throw new Error('Zoom lock missing from index.html; refusing to deploy.');
}
fs.writeFileSync(path.join(out, 'index.html'), index);

const manifest = {
  name: 'Hisab',
  short_name: 'Hisab',
  id: '/',
  start_url: '/',
  scope: '/',
  display: 'standalone',
  display_override: ['standalone', 'minimal-ui'],
  background_color: '#B9E62E',
  theme_color: '#B9E62E',
  icons: [
    { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
    { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
  ],
};
fs.writeFileSync(path.join(out, 'manifest.webmanifest'), JSON.stringify(manifest));

for (const name of ['icon-192.png', 'icon-512.png', 'apple-touch-icon.png']) {
  fs.copyFileSync(path.join(root, 'assets', name), path.join(out, name));
}

console.log(
  `deploy-web ready: ${parts.length} chunks, font inlined (${fontUri.length} chars), icons + manifest copied`,
);
