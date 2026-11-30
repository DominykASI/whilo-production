var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// index.js
var API_ORIGIN = "https://api.whilo.onerall.com";
// The Whilo app container (Pets React app + Dots proxy) reached through a quick
// tunnel. Updated by deploy/route-app/update-upstream.sh when the tunnel restarts.
var APP_UPSTREAM_DEFAULT = "https://5b65875bfd9db9.app.lhr.life";
var OPENBOT_PREVIEW_ORIGIN = "https://openbot.run";
var BANNER_STYLE = `
:root{--whilo-accent:#007cf7;--whilo-accent-2:#00a3ff;--whilo-accent-3:#36c2ff}
.whilo-promo{position:sticky;top:0;z-index:80;display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px 14px;padding:9px 16px;background:linear-gradient(90deg,#007cf7,#00a3ff 55%,#36c2ff);color:#fff;font:600 13px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif;text-align:center;box-shadow:0 6px 24px rgba(0,124,247,.28)}
.whilo-promo strong{font-weight:800;letter-spacing:-.01em}
.whilo-promo .bf{display:inline-flex;align-items:center;border-radius:999px;background:rgba(255,255,255,.18);padding:3px 10px;font-size:11.5px;font-weight:800;letter-spacing:.02em;white-space:nowrap}
.whilo-promo a{display:inline-flex;align-items:center;gap:6px;border-radius:999px;background:#fff;color:#006ad4;padding:6px 14px;font-size:12px;font-weight:800;text-decoration:none;white-space:nowrap;box-shadow:0 2px 10px rgba(0,0,0,.14)}
.whilo-promo a:hover{background:#eaf6ff}
@media(max-width:640px){.whilo-promo{font-size:12px;padding:8px 12px}.whilo-promo .bf{display:none}}
.whilo-video-models{max-width:1180px;margin:0 auto;padding:64px 20px;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;color:#eef2fb}
.whilo-video-models h2{font-size:clamp(24px,4vw,40px);line-height:1.05;letter-spacing:-.04em;margin:0 0 10px}
.whilo-video-models>p{color:#9fabbf;max-width:760px;line-height:1.6;margin:0 0 26px}
.whilo-video-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:12px}
.whilo-video-card{border:1px solid rgba(255,255,255,.1);background:linear-gradient(180deg,rgba(255,255,255,.055),rgba(255,255,255,.015));border-radius:18px;padding:16px}
.whilo-video-card b{display:block;font-size:15px;letter-spacing:-.01em}
.whilo-video-card .maker{color:#7d8aa0;font-size:12px;margin-top:2px}
.whilo-video-card .price{color:#36c2ff;font-size:22px;font-weight:800;letter-spacing:-.03em;margin:12px 0 2px}
.whilo-video-card .price span{color:#7d8aa0;font-size:11px;font-weight:600}
.whilo-video-card .spec{color:#9fabbf;font-size:12px;line-height:1.5}
.whilo-video-card .tag{display:inline-block;margin-top:10px;border-radius:999px;background:rgba(0,124,247,.18);border:1px solid rgba(54,194,255,.35);color:#7dd3fc;padding:3px 8px;font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:.04em}
@media(max-width:560px){.whilo-video-models{padding:44px 16px}}
`;
var BANNER = `<div class="whilo-promo" role="region" aria-label="Oferta Black Friday"><strong>Black Friday no Whilo</strong><span class="bf">Agent Pro+ por R$ 5/m\xEAs \xB7 50% OFF at\xE9 30/11</span><a href="/app">Abrir o Whilo \u2192</a></div>`;
var IMAGE_SECTION = `<section class="whilo-video-models" data-whilo-images><h2>Imagem com os melhores modelos.</h2><p>Gera\xE7\xE3o de imagem inclu\xEDda por plano. Cada modelo entrega um pacote de imagens no primeiro plano \u2014 do volume do Muse ao custo do Grok Imagine.</p><div class="whilo-video-grid">
<div class="whilo-video-card"><b>GPT Image 2.6 Max</b><div class="maker">OpenAI</div><div class="price">20<span> imagens</span></div><div class="spec">qualidade m\xE1xima \xB7 2.6 Max</div><span class="tag">Premium</span></div>
<div class="whilo-video-card"><b>MAI-Image-2.6</b><div class="maker">Microsoft</div><div class="price">100<span> imagens</span></div><div class="spec">at\xE9 100 no primeiro plano</div><span class="tag">Primeiro plano</span></div>
<div class="whilo-video-card"><b>Muse Image</b><div class="maker">Whilo</div><div class="price">400<span> imagens</span></div><div class="spec">maior volume</div><span class="tag">Volume</span></div>
<div class="whilo-video-card"><b>Seedream 5.5</b><div class="maker">ByteDance</div><div class="price">200<span> imagens</span></div><div class="spec">produto e editorial</div><span class="tag">200</span></div>
<div class="whilo-video-card"><b>Nano Banana 2.1</b><div class="maker">Google</div><div class="price">119<span> imagens</span></div><div class="spec">edi\xE7\xE3o e consist\xEAncia</div><span class="tag">119</span></div>
<div class="whilo-video-card"><b>Grok Imagine 2.0</b><div class="maker">xAI</div><div class="price">66<span> imagens</span></div><div class="spec">rascunho e social</div><span class="tag">66</span></div>
</div></section>`;
var VIDEO_SECTION = `<section class="whilo-video-models" data-whilo-videos><h2>V\xEDdeo com os melhores modelos de novembro/2026.</h2><p>Gera v\xEDdeo com Omni Flash 1.2, Kling 4.0, Seedance 2.0, Minimax H3 e Wan 3.0. Selecionados por benchmark e custo por segundo: qualidade de ponta, \xE1udio nativo e op\xE7\xF5es baratas para volume.</p><div class="whilo-video-grid">
<div class="whilo-video-card"><b>Gemini Omni 1.2 Flash</b><div class="maker">Google</div><div class="price">$0.07<span>/s</span></div><div class="spec">15s \xB7 \xE1udio \xB7 720p</div><span class="tag">Melhor custo</span></div>
<div class="whilo-video-card"><b>Wan 3.0</b><div class="maker">Alibaba</div><div class="price">$0.083<span>/s</span></div><div class="spec">30s \xB7 \xE1udio \xB7 720p</div><span class="tag">Top AA</span></div>
<div class="whilo-video-card"><b>MiniMax H3</b><div class="maker">MiniMax</div><div class="price">$0.08<span>/s</span></div><div class="spec">15s \xB7 768p \xB7 2K $0.13/s</div><span class="tag">Melhor 2K</span></div>
<div class="whilo-video-card"><b>MiniMax H3 Highspeed</b><div class="maker">MiniMax</div><div class="price">$0.06<span>/s</span></div><div class="spec">768p \xB7 r\xE1pido</div><span class="tag">R\xE1pido</span></div>
<div class="whilo-video-card"><b>MiniMax H3 Lite</b><div class="maker">MiniMax</div><div class="price">$0.04<span>/s</span></div><div class="spec">768p \xB7 volume</div><span class="tag">Mais barato</span></div>
<div class="whilo-video-card"><b>Seedance 2.0</b><div class="maker">ByteDance</div><div class="price">$0.15<span>/s</span></div><div class="spec">15s \xB7 refer\xEAncias \xB7 \xE1udio</div><span class="tag">Refer\xEAncia</span></div>
<div class="whilo-video-card"><b>Seedance 2.5</b><div class="maker">ByteDance</div><div class="price">$0.23<span>/s</span></div><div class="spec">30s \xB7 30 refer\xEAncias</div><span class="tag">Longo</span></div>
<div class="whilo-video-card"><b>Kling 4.0</b><div class="maker">Kuaishou</div><div class="price">$0.157<span>/s</span></div><div class="spec">30s \xB7 \xE1udio est\xE9reo</div><span class="tag">30s de still</span></div>
<div class="whilo-video-card"><b>Kling 4.0 Flash</b><div class="maker">Kuaishou</div><div class="price">$0.094<span>/s</span></div><div class="spec">20s \xB7 720p</div><span class="tag">Flash</span></div>
<div class="whilo-video-card"><b>Grok Imagine 1.5 Lite</b><div class="maker">xAI</div><div class="price">$0.03<span>/s</span></div><div class="spec">720p \xB7 volume</div><span class="tag">Mais barato</span></div>
<div class="whilo-video-card"><b>Pika 2.5</b><div class="maker">Pika</div><div class="price">$0.04<span>/s</span></div><div class="spec">720p \xB7 rascunho</div><span class="tag">Draft</span></div>
<div class="whilo-video-card"><b>Veo 3.1 Lite</b><div class="maker">Google \xB7 Vertex</div><div class="price">$0.05<span>/s</span></div><div class="spec">720p \xB7 \xE1udio</div><span class="tag">\xC1udio barato</span></div>
</div></section>`;
var PAGE_CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https:",
  "font-src 'self' data:",
  "connect-src 'self' https://api.whilo.onerall.com",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'"
].join("; ");
var PETS_PAGE = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Whilo Pets</title><meta name="description" content="Whilo Pets \u2014 the desktop-native Whilo companion. Download for macOS, Windows and Linux."><style>\n*{box-sizing:border-box}html{color-scheme:dark}body{margin:0;background:#05070c;color:#eef2fb;font-family:Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-font-smoothing:antialiased}\na{color:inherit}\n.site-head{position:sticky;top:0;z-index:40;display:flex;align-items:center;justify-content:space-between;gap:20px;padding:14px 24px;background:rgba(5,7,12,.78);border-bottom:1px solid rgba(255,255,255,.08);backdrop-filter:saturate(160%) blur(18px)}\n.brand{display:inline-flex;align-items:center;gap:10px;font-weight:900;letter-spacing:-.04em;font-size:18px;text-decoration:none}\n.brand-mark{display:inline-flex;width:30px;height:30px;border-radius:9px;overflow:hidden;box-shadow:0 6px 18px rgba(0,124,247,.35)}\n.brand-mark svg{width:100%;height:100%;display:block}\n.site-nav{display:flex;align-items:center;gap:4px;font-size:13px;font-weight:600}\n.site-nav a{padding:8px 12px;border-radius:999px;text-decoration:none;color:#9fabbf}\n.site-nav a:hover{color:#fff;background:rgba(255,255,255,.06)}\n.site-nav a.active{color:#fff;background:rgba(0,124,247,.18);border:1px solid rgba(54,194,255,.28)}\n.site-nav a.cta{background:linear-gradient(90deg,#007cf7,#00a3ff);color:#fff;box-shadow:0 6px 18px rgba(0,124,247,.28)}\n.page{max-width:1100px;margin:0 auto;padding:64px 20px 88px}\n.eyebrow{display:inline-flex;align-items:center;gap:8px;border:1px solid rgba(54,194,255,.35);background:rgba(0,124,247,.12);color:#7dd3fc;border-radius:999px;padding:5px 12px;font-size:11px;font-weight:800;letter-spacing:.12em;text-transform:uppercase}\nh1{font-size:clamp(40px,6vw,72px);line-height:.95;letter-spacing:-.055em;font-weight:900;margin:18px 0 0}\nh1 span{background:linear-gradient(90deg,#007cf7,#36c2ff 55%,#8be9ff);-webkit-background-clip:text;background-clip:text;color:transparent}\n.lead{color:#b7c2d6;font-size:18px;line-height:1.55;max-width:760px;margin:18px 0 0}\n.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px;margin:34px 0 0}\n.card{border:1px solid rgba(255,255,255,.11);background:linear-gradient(180deg,rgba(255,255,255,.055),rgba(255,255,255,.015));border-radius:22px;padding:22px}\n.card h3{margin:0 0 8px;font-size:17px;letter-spacing:-.02em}\n.card p,.card li{color:#b7c2d6;font-size:13.5px;line-height:1.55;margin:0}\n.card ul{margin:8px 0 0;padding-left:18px;display:flex;flex-direction:column;gap:6px}\n.actions{display:flex;gap:10px;flex-wrap:wrap;margin-top:26px}\n.cta{display:inline-flex;align-items:center;justify-content:center;height:44px;padding:0 18px;border-radius:12px;font-size:13px;font-weight:800;text-decoration:none}\n.cta.primary{background:linear-gradient(90deg,#007cf7,#00a3ff);color:#fff;box-shadow:0 8px 24px rgba(0,124,247,.32)}\n.cta.ghost{background:rgba(255,255,255,.04);color:#dfe7f5;border:1px solid rgba(255,255,255,.14)}\n.status{margin-top:22px;border:1px solid rgba(54,194,255,.28);background:rgba(0,124,247,.08);border-radius:18px;padding:18px;color:#b7c2d6;font-size:13px;line-height:1.55}\n.status strong{color:#eef2fb}\ncode{background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12);border-radius:6px;padding:1px 6px;font-size:12px}\n</style></head><body>\n<header class="site-head"><a class="brand" href="/"><span class="brand-mark"><svg viewBox="0 0 240 240" xmlns="http://www.w3.org/2000/svg"><rect width="240" height="240" rx="50" fill="#007cf7"/><g><ellipse cx="84" cy="80" rx="21" ry="27" fill="#fff"/><circle cx="90" cy="84" r="8" fill="#007cf7"/><ellipse cx="156" cy="80" rx="21" ry="27" fill="#fff"/><circle cx="150" cy="84" r="8" fill="#007cf7"/></g><path d="M46 138 C62 112 76 166 96 138 C112 114 128 166 144 138 C164 112 178 166 194 138" fill="none" stroke="#fff" stroke-width="24" stroke-linecap="round" stroke-linejoin="round"/></svg></span>Whilo</a><nav class="site-nav"><a href="/app">App</a><a href="/pricing">Pricing</a><a href="/download">Download</a><a href="/cloud">Cloud</a><a href="/app" class="cta">Sign in</a></nav></header>\n<main class="page">\n<span class="eyebrow">Whilo Pets \xB7 Desktop companion</span>\n<h1>Your agents, <span>with personality.</span></h1>\n<p class="lead"><strong>Whilo Pets</strong> is the desktop-native Whilo experience \u2014 the companion that lives on your computer, runs agents locally, and connects to your Whilo account. Whilo Dots is the full web workspace; Pets is the lightweight, always-close desktop side.</p>\n<div class="actions">\n  <a class="cta primary" href="/app?mode=pets">Open Whilo Pets in Web App</a>\n  <a class="cta ghost" href="https://github.com/nightly-labs/whilo/releases">Get desktop installers</a>\n  <a class="cta ghost" href="/app">Open Whilo Dots (web)</a>\n  <a class="cta ghost" href="/download">All downloads</a>\n</div>\n<div class="grid">\n  <article class="card"><h3>Desktop-first</h3><p>Native Electron app for macOS, Windows and Linux. Your files and agents stay on your machine; connect remotely through your Whilo account when you want.</p></article>\n  <article class="card"><h3>Same account, one auth</h3><p>Sign in with the same email you use on <a href="/app" style="color:#7dd3fc">whilo.onerall.com/app</a>. No second account, no separate token flow \u2014 everything unified.</p></article>\n  <article class="card"><h3>Pets mode</h3><p>Focused companion sidebar (no Agenda/Workflow clutter), quick chat and agent actions \u2014 built for the \u201Calways with you\u201D desktop experience.</p></article>\n  <article class="card"><h3>Connect to web &amp; cloud</h3><ul><li>Install and sign in on desktop</li><li>Enable remote access</li><li>Pick your computer in <a href="/app" style="color:#7dd3fc">/app</a> or <a href="/cloud" style="color:#7dd3fc">buy a Cloud Computer</a></li></ul></article>\n</div>\n<div class="status">\n  <strong>Live now:</strong> <a href="/app?mode=pets" style="color:#7dd3fc;font-weight:700">Whilo Pets in Web App</a> abre o <code>/app</code> em modo Pets (sidebar focada, sem Agenda/Workflow/Tasks/Usage/Server Cloud). Tamb\xE9m dispon\xEDvel como app desktop Electron em <code>openbot/bots &amp; pets - whilo/Whilo-Production</code>. <strong>Distribui\xE7\xE3o desktop:</strong> instaladores via <strong>GitHub Releases</strong> e/ou <strong>Cloudflare R2</strong> (CDN + manifests de auto-update) \u2014 melhor que Containers para bin\xE1rios nativos; Containers servem bem para runtimes/servi\xE7os server-side. P\xE1ginas servidas no edge por Workers.\n</div>\n</main></body></html>';
var DOWNLOAD_PAGE = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Download Whilo for Mac, Windows and Linux</title><meta name="description" content="Download Whilo, the free app that runs AI agents as a team on your computer. macOS, Windows, Linux, and web access."><style>\n*{box-sizing:border-box}html{color-scheme:dark}body{margin:0;background:#05070c;color:#eef2fb;font-family:Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-font-smoothing:antialiased}\na{color:inherit}\n.site-head{position:sticky;top:0;z-index:40;display:flex;align-items:center;justify-content:space-between;gap:20px;padding:14px 24px;background:rgba(5,7,12,.78);border-bottom:1px solid rgba(255,255,255,.08);backdrop-filter:saturate(160%) blur(18px)}\n.brand{display:inline-flex;align-items:center;gap:10px;font-weight:900;letter-spacing:-.04em;font-size:18px;text-decoration:none}\n.brand-mark{display:inline-flex;width:30px;height:30px;border-radius:9px;overflow:hidden;box-shadow:0 6px 18px rgba(0,124,247,.35)}\n.brand-mark svg{width:100%;height:100%;display:block}\n.site-nav{display:flex;align-items:center;gap:4px;font-size:13px;font-weight:600}\n.site-nav a{padding:8px 12px;border-radius:999px;text-decoration:none;color:#9fabbf}\n.site-nav a:hover{color:#fff;background:rgba(255,255,255,.06)}\n.site-nav a.active{color:#fff;background:rgba(0,124,247,.18);border:1px solid rgba(54,194,255,.28)}\n.site-nav a.cta{background:linear-gradient(90deg,#007cf7,#00a3ff);color:#fff;box-shadow:0 6px 18px rgba(0,124,247,.28);border:0}\n.page{max-width:1180px;margin:0 auto;padding:56px 20px 88px}\n.eyebrow{display:inline-flex;align-items:center;gap:8px;border:1px solid rgba(54,194,255,.35);background:rgba(0,124,247,.12);color:#7dd3fc;border-radius:999px;padding:5px 12px;font-size:11px;font-weight:800;letter-spacing:.12em;text-transform:uppercase}\nh1.hero{font-size:clamp(38px,6vw,72px);line-height:.95;letter-spacing:-.055em;font-weight:900;margin:16px 0 0;max-width:920px}\nh1.hero span{background:linear-gradient(90deg,#007cf7,#36c2ff 55%,#8be9ff);-webkit-background-clip:text;background-clip:text;color:transparent}\np.lead{color:#b7c2d6;font-size:18px;line-height:1.55;max-width:760px;margin:18px 0 0}\n.seg{display:inline-flex;align-items:center;gap:4px;padding:4px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.03);border-radius:999px}\n.seg button,.seg a{border:0;background:transparent;color:#9fabbf;border-radius:999px;padding:9px 16px;font:inherit;font-size:13px;font-weight:800;cursor:pointer;text-decoration:none}\n.seg button[aria-pressed="true"],.seg a.active{background:#007cf7;color:#fff;box-shadow:0 4px 14px rgba(0,124,247,.35)}\n.seg.small button{padding:7px 13px;font-size:12px}\n.section-head{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;margin:44px 0 18px}\n.section-head h2{font-size:clamp(24px,3vw,34px);letter-spacing:-.04em;margin:0}\n.section-head p{color:#7d8aa0;font-size:13px;margin:0}\n.cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}\n@media(max-width:980px){.cards{grid-template-columns:1fr}}\n.card{position:relative;display:flex;flex-direction:column;gap:14px;border:1px solid rgba(255,255,255,.11);background:linear-gradient(180deg,rgba(255,255,255,.055),rgba(255,255,255,.015));border-radius:22px;padding:22px;min-height:100%}\n.card:hover{transform:translateY(-2px);border-color:rgba(54,194,255,.38);transition:transform .16s ease,border-color .16s ease}\n.card.featured{border-color:rgba(54,194,255,.55);background:linear-gradient(180deg,rgba(0,124,247,.16),rgba(255,255,255,.02));box-shadow:0 0 50px -20px rgba(0,124,247,.6)}\n.badge{position:absolute;top:16px;right:16px;border-radius:999px;background:rgba(0,124,247,.2);border:1px solid rgba(54,194,255,.4);color:#9be1ff;padding:3px 9px;font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:.06em}\n.card h3{margin:0;font-size:16px;font-weight:800;letter-spacing:-.02em}\n.card .tag{color:#8f9bb1;font-size:12.5px;line-height:1.5;min-height:36px}\n.price-row{display:flex;align-items:flex-end;gap:6px;margin:2px 0}\n.price-row strong{font-size:46px;line-height:1;letter-spacing:-.05em;font-weight:900}\n.price-row small{color:#7d8aa0;font-size:11px;padding-bottom:6px}\n.was{color:#7d8aa0;font-size:12px;text-decoration:line-through}\n.sub{color:#7dd3fc;font-size:11px;font-weight:700}\n.card ul{list-style:none;margin:2px 0 0;padding:0;display:flex;flex-direction:column;gap:8px;font-size:13px;color:#b7c2d6}\n.card li{display:flex;gap:8px;align-items:flex-start}\n.card li:before{content:"";width:15px;height:15px;flex:0 0 15px;border-radius:50%;background:rgba(0,124,247,.18);border:1px solid rgba(54,194,255,.38);margin-top:2px;box-shadow:inset 0 0 0 3px rgba(0,124,247,.25)}\n.cta{margin-top:auto;display:flex;align-items:center;justify-content:center;height:44px;border-radius:12px;background:#fff;color:#006ad4;font-size:13px;font-weight:800;text-decoration:none;transition:filter .15s,transform .15s}\n.cta:hover{filter:brightness(.95)}\n.cta.primary{background:linear-gradient(90deg,#007cf7,#00a3ff);color:#fff;box-shadow:0 8px 24px rgba(0,124,247,.32)}\n.cta.ghost{background:rgba(255,255,255,.04);color:#dfe7f5;border:1px solid rgba(255,255,255,.14)}\n.teams-grid{display:grid;grid-template-columns:1.15fr .85fr;gap:14px}\n@media(max-width:900px){.teams-grid{grid-template-columns:1fr}.site-nav a.hide-m{display:none}}\n.team-panel{display:none;flex-direction:column;gap:14px}\n.team-panel.active{display:flex}\n.note{color:#7d8aa0;font-size:12.5px;line-height:1.65;margin:26px 0 0;max-width:860px}\n.note a{color:#7dd3fc}\n.hidden{display:none!important}\n.dl-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px;margin:34px 0 0}\n.dl-card{display:flex;flex-direction:column;gap:14px;border:1px solid rgba(255,255,255,.11);background:linear-gradient(180deg,rgba(255,255,255,.055),rgba(255,255,255,.015));border-radius:22px;padding:22px}\n.dl-card:hover{transform:translateY(-2px);border-color:rgba(54,194,255,.38);transition:transform .16s ease,border-color .16s ease}\n.dl-head{display:flex;align-items:center;gap:12px}\n.dl-ico{display:inline-flex;width:40px;height:40px;align-items:center;justify-content:center;border-radius:12px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.1)}\n.dl-ico img{width:22px;height:22px;object-fit:contain}.dl-card h3{margin:0;font-size:19px;letter-spacing:-.03em}\n.dl-specs{display:grid;grid-template-columns:auto 1fr;gap:6px 14px;font-size:12.5px;color:#9fabbf;margin:0}\n.dl-specs dt{color:#66738c}.dl-specs dd{margin:0;color:#cfe0f7}\n.dl-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:auto}\n.dl-btn{display:inline-flex;align-items:center;justify-content:center;border-radius:10px;padding:10px 14px;font-size:12.5px;font-weight:800;text-decoration:none;background:#fff;color:#006ad4}\n.dl-btn.alt{background:rgba(255,255,255,.05);color:#dfe7f5;border:1px solid rgba(255,255,255,.14)}\n.dl-link{color:#7dd3fc;font-size:12.5px;font-weight:700;text-decoration:none}.dl-link:hover{text-decoration:underline}\n.steps{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:12px;margin:40px 0 0}\n.step{border:1px solid rgba(255,255,255,.1);border-radius:16px;padding:18px;background:rgba(255,255,255,.03)}\n.step strong{display:block;font-size:14px;margin-bottom:6px;letter-spacing:-.02em}\n.step span{color:#9fabbf;font-size:12.5px;line-height:1.55}\n.footer-links{display:flex;flex-wrap:wrap;gap:18px;margin:30px 0 0;font-size:12.5px}\n.footer-links a{color:#9fabbf;text-decoration:none}.footer-links a:hover{color:#fff}\n.cloud-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(270px,1fr));gap:14px;margin:26px 0 0}\n.status-box{margin:22px 0 0;border:1px solid rgba(54,194,255,.28);background:rgba(0,124,247,.08);border-radius:18px;padding:18px}\n.status-box h3{margin:0 0 6px;font-size:14px}\n.status-box p,.status-box li{color:#b7c2d6;font-size:13px;line-height:1.55}\n.status-box ul{margin:8px 0 0;padding-left:18px}\ncode.k{background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12);border-radius:6px;padding:1px 6px;font-size:12px}\n</style></head><body><header class="site-head"><a class="brand" href="/"><span class="brand-mark"><svg viewBox="0 0 240 240" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><rect width="240" height="240" rx="50" fill="#007cf7"/><g><ellipse cx="84" cy="80" rx="21" ry="27" fill="#fff"/><circle cx="90" cy="84" r="8" fill="#007cf7"/><ellipse cx="156" cy="80" rx="21" ry="27" fill="#fff"/><circle cx="150" cy="84" r="8" fill="#007cf7"/></g><path d="M46 138 C62 112 76 166 96 138 C112 114 128 166 144 138 C164 112 178 166 194 138" fill="none" stroke="#fff" stroke-width="24" stroke-linecap="round" stroke-linejoin="round"/></svg></span>Whilo</a><nav class="site-nav"><a href="/app" class="hide-m">App</a><a href="/pricing">Pricing</a><a href="/download" class="active">Download</a><a href="/cloud">Cloud</a><a href="/app" class="cta">Sign in</a></nav></header><main class="page">\n<span class="eyebrow">Whilo Desktop</span>\n<h1 class="hero">Download Whilo.</h1>\n<p class="lead">Free for Mac, Windows and Linux, with apps for iPhone and Android and full web access. Get the installer for this computer, or choose a system below for its requirements and install steps.</p>\n<div style="margin-top:22px;display:flex;gap:10px;flex-wrap:wrap">\n  <a class="cta primary" style="height:42px;padding:0 18px" href="/download/macos/latest">Download for macOS</a>\n  <a class="cta ghost" style="height:42px;padding:0 18px" href="/app">Open the web app</a>\n</div>\n\n<div class="dl-grid">\n  <article class="dl-card"><div class="dl-head"><span class="dl-ico"><img src="https://cdn.simpleicons.org/apple/ffffff" alt=""></span><h3>macOS</h3></div>\n    <dl class="dl-specs"><dt>System</dt><dd>macOS 13 Ventura or later</dd><dt>Processor</dt><dd>Apple silicon or Intel</dd><dt>File</dt><dd>DMG, notarized by Apple</dd></dl>\n    <div class="dl-actions"><a class="dl-btn" href="/download/macos/latest">Apple silicon</a><a class="dl-btn alt" href="/download/macos/latest?arch=x64">Intel</a></div>\n    <a class="dl-link" href="https://github.com/nightly-labs/whilo/releases/latest">Requirements and install steps \u2192</a></article>\n  <article class="dl-card"><div class="dl-head"><span class="dl-ico"><svg width="22" height="22" viewBox="0 0 24 24" fill="#fff"><path d="M3 3h8v8H3zm10 0h8v8h-8zM3 13h8v8H3zm10 0h8v8h-8z"/></svg></span><h3>Windows</h3></div>\n    <dl class="dl-specs"><dt>System</dt><dd>Windows 10 or 11</dd><dt>Processor</dt><dd>x64, Intel or AMD</dd><dt>File</dt><dd>Installer (.exe)</dd></dl>\n    <div class="dl-actions"><a class="dl-btn" href="/download/windows/latest">Windows x64</a></div>\n    <a class="dl-link" href="https://github.com/nightly-labs/whilo/releases/latest">Requirements and install steps \u2192</a></article>\n  <article class="dl-card"><div class="dl-head"><span class="dl-ico"><img src="https://cdn.simpleicons.org/linux/ffffff" alt=""></span><h3>Linux</h3></div>\n    <dl class="dl-specs"><dt>System</dt><dd>Any 64-bit distribution</dd><dt>Processor</dt><dd>x64 or arm64</dd><dt>File</dt><dd>AppImage and .deb</dd></dl>\n    <div class="dl-actions"><a class="dl-btn" href="/download/linux/latest">x64</a><a class="dl-btn alt" href="/download/linux/latest?arch=arm64">arm64</a></div>\n    <a class="dl-link" href="https://github.com/nightly-labs/whilo/releases/latest">Requirements and install steps \u2192</a></article>\n  <article class="dl-card"><div class="dl-head"><span class="dl-ico"><img src="https://cdn.simpleicons.org/apple/ffffff" alt=""></span><h3>iPhone</h3></div>\n    <dl class="dl-specs"><dt>System</dt><dd>iOS 16.4 or later</dd><dt>Store</dt><dd>Web app (installable)</dd><dt>Needs</dt><dd>Whilo on a computer</dd></dl>\n    <div class="dl-actions"><a class="dl-btn" href="/app">Open the web app</a></div>\n    <a class="dl-link" href="https://github.com/nightly-labs/whilo/releases">Release notes \u2192</a></article>\n  <article class="dl-card"><div class="dl-head"><span class="dl-ico"><img src="https://cdn.simpleicons.org/android/ffffff" alt=""></span><h3>Android</h3></div>\n    <dl class="dl-specs"><dt>System</dt><dd>Android 7.0 or later</dd><dt>Store</dt><dd>Web app (installable)</dd><dt>Needs</dt><dd>Whilo on a computer</dd></dl>\n    <div class="dl-actions"><a class="dl-btn" href="/app">Open the web app</a></div>\n    <a class="dl-link" href="https://github.com/nightly-labs/whilo/releases">Release notes \u2192</a></article>\n  <article class="dl-card"><div class="dl-head"><span class="dl-ico"><span style="font-weight:900;font-size:18px;color:#7dd3fc">W</span></span><h3>Whilo Pets</h3></div>\n    <dl class="dl-specs"><dt>Type</dt><dd>Desktop companion (Electron)</dd><dt>Platforms</dt><dd>macOS, Windows, Linux</dd><dt>Status</dt><dd>Packaging &amp; rollout in progress</dd></dl>\n    <div class="dl-actions"><a class="dl-btn alt" href="https://github.com/nightly-labs/whilo/releases">Check releases</a></div>\n    <a class="dl-link" href="/app">Use Whilo Dots on the web now \u2192</a></article>\n</div>\n\n<div class="steps">\n  <div class="step"><strong>1 \xB7 Install and open Whilo</strong><span>Download the desktop app for your system. Your files and agents stay on your machine.</span></div>\n  <div class="step"><strong>2 \xB7 Sign in</strong><span>Use the same email as your web account at whilo.onerall.com \u2014 one account everywhere, no duplicate auth.</span></div>\n  <div class="step"><strong>3 \xB7 Turn on remote access</strong><span>In the desktop app enable Remote, then back in <a href="/app" style="color:#7dd3fc">/app</a> refresh servers and pick your computer. Or <a href="/app?buy=cloud" style="color:#7dd3fc">buy a Cloud Computer</a>.</span></div>\n</div>\n\n<div style="margin-top:26px;display:flex;gap:10px;flex-wrap:wrap">\n  <a class="cta primary" style="height:42px;padding:0 18px" href="/app?buy=cloud">Buy a Cloud Computer</a>\n  <a class="cta ghost" style="height:42px;padding:0 18px" href="/pricing">See plans</a>\n</div>\n\n<footer class="footer-links"><a href="https://github.com/nightly-labs/whilo/releases">Release notes</a><a href="https://github.com/nightly-labs/whilo/releases">All releases on GitHub</a><a href="https://github.com/nightly-labs/whilo/blob/main/docs/TROUBLESHOOTING.md">Troubleshooting</a><a href="/cloud">Cloud computers</a><a href="/docs">Documentation</a></footer>\n</main></body></html>';
var CLOUD_PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Whilo Cloud Computers</title><meta name="description" content="Always-on cloud computers for Whilo agents. Provision, wake, restart and manage with Boat.dev and Stripe."><style>
*{box-sizing:border-box}html{color-scheme:dark}body{margin:0;background:#05070c;color:#eef2fb;font-family:Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-font-smoothing:antialiased}
a{color:inherit}
.site-head{position:sticky;top:0;z-index:40;display:flex;align-items:center;justify-content:space-between;gap:20px;padding:14px 24px;background:rgba(5,7,12,.78);border-bottom:1px solid rgba(255,255,255,.08);backdrop-filter:saturate(160%) blur(18px)}
.brand{display:inline-flex;align-items:center;gap:10px;font-weight:900;letter-spacing:-.04em;font-size:18px;text-decoration:none}
.brand-mark{display:inline-flex;width:30px;height:30px;border-radius:9px;overflow:hidden;box-shadow:0 6px 18px rgba(0,124,247,.35)}
.brand-mark svg{width:100%;height:100%;display:block}
.site-nav{display:flex;align-items:center;gap:4px;font-size:13px;font-weight:600}
.site-nav a{padding:8px 12px;border-radius:999px;text-decoration:none;color:#9fabbf}
.site-nav a:hover{color:#fff;background:rgba(255,255,255,.06)}
.site-nav a.active{color:#fff;background:rgba(0,124,247,.18);border:1px solid rgba(54,194,255,.28)}
.site-nav a.cta{background:linear-gradient(90deg,#007cf7,#00a3ff);color:#fff;box-shadow:0 6px 18px rgba(0,124,247,.28);border:0}
.page{max-width:1180px;margin:0 auto;padding:56px 20px 88px}
.eyebrow{display:inline-flex;align-items:center;gap:8px;border:1px solid rgba(54,194,255,.35);background:rgba(0,124,247,.12);color:#7dd3fc;border-radius:999px;padding:5px 12px;font-size:11px;font-weight:800;letter-spacing:.12em;text-transform:uppercase}
h1.hero{font-size:clamp(38px,6vw,72px);line-height:.95;letter-spacing:-.055em;font-weight:900;margin:16px 0 0;max-width:920px}
h1.hero span{background:linear-gradient(90deg,#007cf7,#36c2ff 55%,#8be9ff);-webkit-background-clip:text;background-clip:text;color:transparent}
p.lead{color:#b7c2d6;font-size:18px;line-height:1.55;max-width:760px;margin:18px 0 0}
.seg{display:inline-flex;align-items:center;gap:4px;padding:4px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.03);border-radius:999px}
.seg button,.seg a{border:0;background:transparent;color:#9fabbf;border-radius:999px;padding:9px 16px;font:inherit;font-size:13px;font-weight:800;cursor:pointer;text-decoration:none}
.seg button[aria-pressed="true"],.seg a.active{background:#007cf7;color:#fff;box-shadow:0 4px 14px rgba(0,124,247,.35)}
.seg.small button{padding:7px 13px;font-size:12px}
.section-head{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;margin:44px 0 18px}
.section-head h2{font-size:clamp(24px,3vw,34px);letter-spacing:-.04em;margin:0}
.section-head p{color:#7d8aa0;font-size:13px;margin:0}
.cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}
@media(max-width:980px){.cards{grid-template-columns:1fr}}
.card{position:relative;display:flex;flex-direction:column;gap:14px;border:1px solid rgba(255,255,255,.11);background:linear-gradient(180deg,rgba(255,255,255,.055),rgba(255,255,255,.015));border-radius:22px;padding:22px;min-height:100%}
.card:hover{transform:translateY(-2px);border-color:rgba(54,194,255,.38);transition:transform .16s ease,border-color .16s ease}
.card.featured{border-color:rgba(54,194,255,.55);background:linear-gradient(180deg,rgba(0,124,247,.16),rgba(255,255,255,.02));box-shadow:0 0 50px -20px rgba(0,124,247,.6)}
.badge{position:absolute;top:16px;right:16px;border-radius:999px;background:rgba(0,124,247,.2);border:1px solid rgba(54,194,255,.4);color:#9be1ff;padding:3px 9px;font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:.06em}
.card h3{margin:0;font-size:16px;font-weight:800;letter-spacing:-.02em}
.card .tag{color:#8f9bb1;font-size:12.5px;line-height:1.5;min-height:36px}
.price-row{display:flex;align-items:flex-end;gap:6px;margin:2px 0}
.price-row strong{font-size:46px;line-height:1;letter-spacing:-.05em;font-weight:900}
.price-row small{color:#7d8aa0;font-size:11px;padding-bottom:6px}
.was{color:#7d8aa0;font-size:12px;text-decoration:line-through}
.sub{color:#7dd3fc;font-size:11px;font-weight:700}
.card ul{list-style:none;margin:2px 0 0;padding:0;display:flex;flex-direction:column;gap:8px;font-size:13px;color:#b7c2d6}
.card li{display:flex;gap:8px;align-items:flex-start}
.card li:before{content:"";width:15px;height:15px;flex:0 0 15px;border-radius:50%;background:rgba(0,124,247,.18);border:1px solid rgba(54,194,255,.38);margin-top:2px;box-shadow:inset 0 0 0 3px rgba(0,124,247,.25)}
.cta{margin-top:auto;display:flex;align-items:center;justify-content:center;height:44px;border-radius:12px;background:#fff;color:#006ad4;font-size:13px;font-weight:800;text-decoration:none;transition:filter .15s,transform .15s}
.cta:hover{filter:brightness(.95)}
.cta.primary{background:linear-gradient(90deg,#007cf7,#00a3ff);color:#fff;box-shadow:0 8px 24px rgba(0,124,247,.32)}
.cta.ghost{background:rgba(255,255,255,.04);color:#dfe7f5;border:1px solid rgba(255,255,255,.14)}
.teams-grid{display:grid;grid-template-columns:1.15fr .85fr;gap:14px}
@media(max-width:900px){.teams-grid{grid-template-columns:1fr}.site-nav a.hide-m{display:none}}
.team-panel{display:none;flex-direction:column;gap:14px}
.team-panel.active{display:flex}
.note{color:#7d8aa0;font-size:12.5px;line-height:1.65;margin:26px 0 0;max-width:860px}
.note a{color:#7dd3fc}
.hidden{display:none!important}
.dl-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px;margin:34px 0 0}
.dl-card{display:flex;flex-direction:column;gap:14px;border:1px solid rgba(255,255,255,.11);background:linear-gradient(180deg,rgba(255,255,255,.055),rgba(255,255,255,.015));border-radius:22px;padding:22px}
.dl-card:hover{transform:translateY(-2px);border-color:rgba(54,194,255,.38);transition:transform .16s ease,border-color .16s ease}
.dl-head{display:flex;align-items:center;gap:12px}
.dl-ico{display:inline-flex;width:40px;height:40px;align-items:center;justify-content:center;border-radius:12px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.1)}
.dl-ico img{width:22px;height:22px;object-fit:contain}.dl-card h3{margin:0;font-size:19px;letter-spacing:-.03em}
.dl-specs{display:grid;grid-template-columns:auto 1fr;gap:6px 14px;font-size:12.5px;color:#9fabbf;margin:0}
.dl-specs dt{color:#66738c}.dl-specs dd{margin:0;color:#cfe0f7}
.dl-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:auto}
.dl-btn{display:inline-flex;align-items:center;justify-content:center;border-radius:10px;padding:10px 14px;font-size:12.5px;font-weight:800;text-decoration:none;background:#fff;color:#006ad4}
.dl-btn.alt{background:rgba(255,255,255,.05);color:#dfe7f5;border:1px solid rgba(255,255,255,.14)}
.dl-link{color:#7dd3fc;font-size:12.5px;font-weight:700;text-decoration:none}.dl-link:hover{text-decoration:underline}
.steps{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:12px;margin:40px 0 0}
.step{border:1px solid rgba(255,255,255,.1);border-radius:16px;padding:18px;background:rgba(255,255,255,.03)}
.step strong{display:block;font-size:14px;margin-bottom:6px;letter-spacing:-.02em}
.step span{color:#9fabbf;font-size:12.5px;line-height:1.55}
.footer-links{display:flex;flex-wrap:wrap;gap:18px;margin:30px 0 0;font-size:12.5px}
.footer-links a{color:#9fabbf;text-decoration:none}.footer-links a:hover{color:#fff}
.cloud-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(270px,1fr));gap:14px;margin:26px 0 0}
.status-box{margin:22px 0 0;border:1px solid rgba(54,194,255,.28);background:rgba(0,124,247,.08);border-radius:18px;padding:18px}
.status-box h3{margin:0 0 6px;font-size:14px}
.status-box p,.status-box li{color:#b7c2d6;font-size:13px;line-height:1.55}
.status-box ul{margin:8px 0 0;padding-left:18px}
code.k{background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12);border-radius:6px;padding:1px 6px;font-size:12px}
</style></head><body><header class="site-head"><a class="brand" href="/"><span class="brand-mark"><svg viewBox="0 0 240 240" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><rect width="240" height="240" rx="50" fill="#007cf7"/><g><ellipse cx="84" cy="80" rx="21" ry="27" fill="#fff"/><circle cx="90" cy="84" r="8" fill="#007cf7"/><ellipse cx="156" cy="80" rx="21" ry="27" fill="#fff"/><circle cx="150" cy="84" r="8" fill="#007cf7"/></g><path d="M46 138 C62 112 76 166 96 138 C112 114 128 166 144 138 C164 112 178 166 194 138" fill="none" stroke="#fff" stroke-width="24" stroke-linecap="round" stroke-linejoin="round"/></svg></span>Whilo</a><nav class="site-nav"><a href="/app" class="hide-m">App</a><a href="/pricing">Pricing</a><a href="/download">Download</a><a href="/cloud" class="active">Cloud</a><a href="/app" class="cta">Sign in</a></nav></header><main class="page">
<span class="eyebrow">Whilo Cloud \xB7 Boat.dev</span>
<h1 class="hero">Always-on computers <span>for your agents.</span></h1>
<p class="lead">A Linux computer that keeps working while yours is off. It starts when you use it, sleeps after 15 minutes without use, and keeps its data. Provisioned on Boat.dev, billed via Stripe \u2014 end-to-end connected in the Whilo API.</p>
<div style="margin-top:22px;display:flex;gap:10px;flex-wrap:wrap;align-items:center">
  <a class="cta primary" style="height:42px;padding:0 18px" href="/app?buy=cloud">Buy in the app</a>
  <a class="cta ghost" style="height:42px;padding:0 18px" href="/pricing">See product plans</a>
  <div class="seg small" role="group" aria-label="Billing period" style="margin-left:4px"><button type="button" data-cbilling="month" aria-pressed="true">Monthly</button><button type="button" data-cbilling="year" aria-pressed="false">Yearly \xB7 \u221220%</button></div>
</div>

<div class="cloud-grid" id="cloud-plans">
  <article class="card"><h3>Starter</h3><p class="tag">One person, small jobs and a single site.</p><div class="price-row"><strong data-cm="\u20AC20" data-cy="\u20AC16">\u20AC20</strong><small data-cunit>/ month</small></div><div class="sub">Boat small \xB7 2 vCPU \xB7 4 GB RAM \xB7 12 GB disk</div><ul><li>1 member (owner)</li><li>3 hosted sites</li><li>Base speed (1\xD7)</li><li>Auto-sleep &amp; instant wake</li></ul><a class="cta ghost" href="/app?buy=cloud&cloud_plan=starter">Choose Starter</a></article>
  <article class="card featured"><span class="badge">Best value</span><h3>Standard</h3><p class="tag">A small team, heavier work and 10 sites.</p><div class="price-row"><strong data-cm="\u20AC50" data-cy="\u20AC40">\u20AC50</strong><small data-cunit>/ month</small></div><div class="sub">Boat default \xB7 4 vCPU \xB7 8 GB RAM \xB7 50 GB disk</div><ul><li>5 members</li><li>10 hosted sites</li><li>2\xD7 the Starter speed</li><li>Auto-sleep &amp; instant wake</li></ul><a class="cta primary" href="/app?buy=cloud&cloud_plan=standard">Choose Standard</a></article>
  <article class="card"><h3>Pro</h3><p class="tag">The fastest machine, the most room and 50 sites.</p><div class="price-row"><strong data-cm="\u20AC100" data-cy="\u20AC80">\u20AC100</strong><small data-cunit>/ month</small></div><div class="sub">Boat large \xB7 8 vCPU \xB7 16 GB RAM \xB7 125 GB disk</div><ul><li>10 members</li><li>50 hosted sites</li><li>4\xD7 the Starter speed</li><li>Auto-sleep &amp; instant wake</li></ul><a class="cta ghost" href="/app?buy=cloud&cloud_plan=pro">Choose Pro</a></article>
</div>
<p class="note">Cloud computer list prices (EUR shown; USD/PLN available in checkout): Starter \u20AC20/$25/80 z\u0142 \xB7 Standard \u20AC50/$60/200 z\u0142 \xB7 Pro \u20AC100/$120/400 z\u0142 per month. Yearly billing is 12 months less 20%. Powered by <strong>boat.dev</strong> machines and <strong>Stripe</strong> subscriptions via the Whilo hosting API (<code class="k">/v2/hosting/*</code>).</p>

<div class="status-box">
  <h3>Connection status \u2014 live</h3>
  <p>Stripe and Boat are wired into <code class="k">whilo-auth-api</code>. This page reads the same health check the app uses, so it never claims more than the API can do.</p>
  <ul id="live-status">
    <li>API: <strong data-svc="api">checking\u2026</strong></li>
    <li>Hosted servers: <strong data-svc="hosting">checking\u2026</strong></li>
  </ul>
  <p style="margin-top:10px"><strong>To take real payments and start machines:</strong></p>
  <ul>
    <li><strong>Boat billing:</strong> the storage account needs a payment method before it can create a builder or a sandbox \u2014 without it every create answers <code class="k">402 billing_required</code>.</li>
    <li><strong>Boat template:</strong> publish the release snapshot once (see <code class="k">scripts/hosting/build-boat-template.ts</code>) and set <code class="k">HOSTED_SERVER_TEMPLATE</code> to its exact name.</li>
    <li><strong>Boat webhook:</strong> register <code class="k">https://api.whilo.onerall.com/v2/hosting/boat/webhook</code> for <code class="k">sandbox.ready</code>, <code class="k">sandbox.error</code>, <code class="k">sandbox.archived</code>, <code class="k">sandbox.hydrated</code>. The key that does this needs <code class="k">account.admin</code>.</li>
    <li><strong>Stripe:</strong> the catalog, the Customer Portal and the webhook are already created for live keys.</li>
  </ul>
</div>

<div style="margin-top:22px;display:flex;gap:10px;flex-wrap:wrap">
  <a class="cta primary" style="height:42px;padding:0 18px" href="/app?buy=cloud">Open Cloud in the app</a>
  <a class="cta ghost" style="height:42px;padding:0 18px" href="/download">Download desktop</a>
</div>
</main>
<script>
(function(){var b='month';function r(){document.querySelectorAll('[data-cbilling]').forEach(function(x){x.setAttribute('aria-pressed',String(x.getAttribute('data-cbilling')===b))});document.querySelectorAll('[data-cm]').forEach(function(el){el.textContent=el.getAttribute(b==='year'?'data-cy':'data-cm')});document.querySelectorAll('[data-cunit]').forEach(function(el){el.textContent=b==='year'?'/ month, billed yearly':'/ month'})}(async function(){function set(k,v,ok){var el=document.querySelector('[data-svc="'+k+'"]');if(!el)return;el.textContent=v;el.style.color=ok?'#7ef7c1':'#ffb3ba'}try{var r=await fetch('https://api.whilo.onerall.com/health/ready',{cache:'no-store'});set('api',r.ok?'ready':'error '+r.status,r.ok)}catch(e){set('api','unreachable',false)}try{var h=await fetch('https://api.whilo.onerall.com/health/hosting',{cache:'no-store'});var j=h.ok?await h.json():null;set('hosting',h.ok?'ready':'not ready ('+h.status+')',h.ok)}catch(e){set('hosting','unreachable',false)}})();document.querySelectorAll('[data-cbilling]').forEach(function(x){x.addEventListener('click',function(){b=x.getAttribute('data-cbilling');r()})});r()})();
<\/script></body></html>`;
async function pricingPage(request, incoming, path) {
  const response = await proxy(request, incoming, path, undefined, API_ORIGIN);
  const type = response.headers.get("content-type") || "";
  if (!type.includes("text/html")) return response;
  const headers = new Headers(response.headers);
  headers.set("cache-control", "no-store, no-cache, must-revalidate");
  headers.set("content-security-policy", PAGE_CSP);
  headers.set("x-frame-options", "DENY");
  headers.set("x-whilo-edge", "pricing-live");
  return new Response(response.body, { status: response.status, headers });
}
__name(pricingPage, "pricingPage");
async function landing(request) {
  const response = await fetch(`${API_ORIGIN}/`, {
    headers: { "accept-language": request.headers.get("accept-language") ?? "pt-BR" }
  });
  const type = response.headers.get("content-type") ?? "";
  if (!type.includes("text/html")) return response;
  let html = await response.text();
  html = html.replace("</head>", `<style>${BANNER_STYLE}</style></head>`);
  html = html.replace(/Free for personal use/g, "10 a 20x vezes mais barato que Bots, Dots, Muse & Duets!!");
  html = html.replace(/(<p class="landing-pricing-amount"[^>]*data-amount=")\$0("[^>]*>)\$0(<\/p>)/g, (m, a, b, c) => a + "$5" + b + "$5" + c);
  html = html.replace("Whilo costs $0", () => "Whilo costs $5");
  html = html.replace(/<body[^>]*>/i, (m) => m + BANNER);
  html = html.replace("</body>", `${IMAGE_SECTION}${VIDEO_SECTION}</body>`);
  const headers = new Headers(response.headers);
  headers.set("cache-control", "no-store");
  headers.set("content-security-policy", PAGE_CSP);
  headers.set("x-frame-options", "DENY");
  headers.set("x-content-type-options", "nosniff");
  headers.set("x-whilo-edge", "apex-landing-v2");
  return new Response(html, { status: response.status, headers });
}
__name(landing, "landing");
async function appPreview(request, bootPath) {
  const target = new URL(`${OPENBOT_PREVIEW_ORIGIN}/app-preview`);
  target.search = new URL(request.url).search;
  const upstream = await fetch(target.toString(), {
    headers: { "accept-language": request.headers.get("accept-language") ?? "pt-BR" },
    redirect: "manual"
  });
  const type = upstream.headers.get("content-type") ?? "";
  if (!type.includes("text/html")) {
    const headers2 = new Headers(upstream.headers);
    headers2.set("cache-control", "no-store");
    return new Response(upstream.body, { status: upstream.status, headers: headers2 });
  }
  let html = await upstream.text();
  if (bootPath) html = html.replace("<head>", `<head><script>try{history.replaceState(null,"",${JSON.stringify(bootPath)}+location.search+location.hash)}catch{}</script>`);
  html = html.replace(/(["'`(=])\/assets\//g, `$1${OPENBOT_PREVIEW_ORIGIN}/assets/`);
  const previewCsp = [
    "default-src 'self' https://openbot.run",
    "script-src 'self' 'unsafe-inline' https://openbot.run",
    "style-src 'self' 'unsafe-inline' https://openbot.run",
    "img-src 'self' data: https:",
    "font-src 'self' data: https://openbot.run",
    "connect-src 'self' https://api.whilo.onerall.com https://openbot.run",
    "frame-ancestors 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'"
  ].join("; ");
  const headers = new Headers();
  headers.set("content-type", "text/html; charset=utf-8");
  headers.set("cache-control", "no-store, no-cache, must-revalidate");
  headers.set("content-security-policy", previewCsp);
  headers.set("x-content-type-options", "nosniff");
  headers.set("x-whilo-edge", "app-preview-openbot");
  return new Response(html, { status: upstream.status, headers });
}
__name(appPreview, "appPreview");
function htmlPage(body, extraHeaders = {}) {
  return new Response(body, {
    status: 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "content-security-policy": PAGE_CSP,
      "strict-transport-security": "max-age=31536000; includeSubDomains",
      "x-content-type-options": "nosniff",
      "referrer-policy": "strict-origin-when-cross-origin",
      "x-frame-options": "DENY",
      "permissions-policy": "camera=(), geolocation=(), microphone=(), payment=(), usb=()",
      ...extraHeaders
    }
  });
}
__name(htmlPage, "htmlPage");
async function proxy(request, incoming, path, env, upstreamOverride) {
  const appUpstream = upstreamOverride || (env && env.APP_UPSTREAM) || APP_UPSTREAM_DEFAULT;
  const target = new URL(appUpstream);
  target.pathname = path;
  target.search = incoming.search;
  const headers = new Headers(request.headers);
  headers.set("host", target.host);
  headers.set("x-forwarded-host", incoming.host);
  headers.set("x-forwarded-proto", "https");
  headers.set("sec-fetch-site", "same-origin");
  if (upstreamOverride === API_ORIGIN) {
    // The account service rebuilds its public origin from Origin/Referer for auth and RPC.
    headers.set("origin", API_ORIGIN);
    const referer = headers.get("referer");
    if (referer) {
      try {
        const ref = new URL(referer);
        ref.protocol = target.protocol;
        ref.host = target.host;
        headers.set("referer", ref.toString());
      } catch {
        headers.delete("referer");
      }
    }
  } else {
    // The container owns its own Dots proxy; this worker now routes surfaces itself,
    // so a stale whilo-surface cookie must not reach it.
    const cookie = headers.get("cookie");
    if (cookie) {
      const kept = cookie.split(";").map((part) => part.trim()).filter((part) => part && !part.startsWith("whilo-surface="));
      if (kept.length) headers.set("cookie", kept.join("; "));
      else headers.delete("cookie");
    }
  }
  const response = await fetch(new Request(target.toString(), {
    method: request.method,
    headers,
    body: request.method === "GET" || request.method === "HEAD" ? void 0 : request.body,
    redirect: "manual"
  }));
  const outHeaders = new Headers(response.headers);
  const cookies = typeof response.headers.getSetCookie === "function" ? response.headers.getSetCookie() : [];
  if (cookies.length) {
    outHeaders.delete("set-cookie");
    for (const cookie of cookies) outHeaders.append("set-cookie", cookie.replace(/;\s*Domain=[^;]+/gi, ""));
  }
  const location = outHeaders.get("location");
  if (location) outHeaders.set("location", location.split(appUpstream).join(incoming.origin));
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers: outHeaders });
}
__name(proxy, "proxy");
var SURFACE_COOKIE = "whilo-surface";
function cookieHas(cookieHeader, name, value) {
  if (!cookieHeader) return false;
  return cookieHeader.split(";").some((part) => part.trim() === `${name}=${value}`);
}
__name(cookieHas, "cookieHas");
function surfaceCookieValue(request) {
  const raw = request.headers.get("cookie") ?? "";
  for (const part of raw.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() === SURFACE_COOKIE) return part.slice(eq + 1).trim();
  }
  return "";
}
__name(surfaceCookieValue, "surfaceCookieValue");
function withSurfaceCookie(response, request, surface) {
  const headers = new Headers(response.headers);
  const cookies = typeof response.headers.getSetCookie === "function" ? response.headers.getSetCookie() : [];
  const single = headers.get("set-cookie");
  const all = [...cookies, ...(single && !cookies.length ? [single] : [])];
  const maxAge = surface === "dots" ? 60 * 60 * 24 * 365 : 0;
  all.push(`${SURFACE_COOKIE}=${surface === "dots" ? "dots" : ""}; Path=/; SameSite=Lax; Max-Age=${maxAge}${requestIsHttps(request) ? "; Secure" : ""}`);
  headers.delete("set-cookie");
  for (const cookie of all) headers.append("set-cookie", cookie);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
__name(withSurfaceCookie, "withSurfaceCookie");
function requestIsHttps(request) {
  return new URL(request.url).protocol === "https:";
}
__name(requestIsHttps, "requestIsHttps");
const DOTS_PATH_SCRIPT = '<script>history.replaceState(null,"","/app"+location.search+location.hash)</script>';
const PETS_LINK = '<a href="/app?mode=pets" style="position:fixed;top:14px;right:14px;z-index:2147483647;padding:8px 14px;border-radius:999px;background:rgba(9,9,11,.82);color:#e4e4e7;font:500 12px/1 system-ui,sans-serif;text-decoration:none;border:1px solid rgba(255,255,255,.14);backdrop-filter:blur(8px)">← Whilo Pets</a>';
function dotsDocumentHtml(html, rewritePath) {
  const open = /<head[^>]*>/i.exec(html);
  const inject = rewritePath ? DOTS_PATH_SCRIPT : "";
  let out = inject && open ? html.slice(0, open.index + open[0].length) + inject + html.slice(open.index + open[0].length) : inject ? inject + html : html;
  const bodyClose = /<\/body>/i.exec(out);
  if (bodyClose) out = out.slice(0, bodyClose.index) + PETS_LINK + out.slice(bodyClose.index);
  return out;
}
__name(dotsDocumentHtml, "dotsDocumentHtml");
function surfaceRedirect(request, surface) {
  const url = new URL(request.url);
  url.pathname = "/app";
  url.searchParams.delete("mode");
  const headers = new Headers({ location: url.toString() });
  headers.append("set-cookie", `${SURFACE_COOKIE}=${surface}; Path=/; SameSite=Lax; Max-Age=${60 * 60 * 24 * 365}; Secure`);
  return new Response(null, { status: 302, headers });
}
__name(surfaceRedirect, "surfaceRedirect");
async function dotsPage(request, incoming, env) {
  const path = new URL(request.url).pathname;
  const upPath = path === "/app/dots" || path === "/app/dots/" ? "/app" : `/app${path.slice("/app/dots".length)}`;
  const res = await proxy(request, incoming, upPath, env, API_ORIGIN);
  const ct = res.headers.get("content-type") || "";
  const isDoc = (request.method === "GET" || request.method === "HEAD") && ct.includes("text/html");
  if (!isDoc) return withSurfaceCookie(res, request, "dots");
  const html = dotsDocumentHtml(await res.text(), true);
  const headers = new Headers();
  for (const [name, value] of res.headers.entries()) {
    if (name.toLowerCase() !== "set-cookie") headers.set(name, value);
  }
  const cookies = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
  const single = res.headers.get("set-cookie");
  for (const cookie of cookies.length ? cookies : single ? [single] : []) headers.append("set-cookie", cookie);
  headers.delete("content-length");
  headers.set("cache-control", "no-store, no-cache, must-revalidate");
  headers.append("set-cookie", `${SURFACE_COOKIE}=dots; Path=/; SameSite=Lax; Max-Age=${60 * 60 * 24 * 365}; Secure`);
  return new Response(html, { status: res.status, statusText: res.statusText, headers });
}
__name(dotsPage, "dotsPage");
function normalizeAppMode(value) {
  return value === "pets" || value === "dots" ? value : "";
}
__name(normalizeAppMode, "normalizeAppMode");
function injectAppBoot(html, requestedMode) {
  const mode = normalizeAppMode(requestedMode);
  const modeJson = JSON.stringify(mode);
  const boot = "<script>(function(){try{var requested=" + modeJson + `;var p=new URLSearchParams(location.search);var q=p.get("mode");var m=(q==="pets"||q==="dots")?q:requested;if(m==="pets"||m==="dots"){try{localStorage.setItem("whilo:mode",m);}catch(e){}try{document.documentElement.setAttribute("data-whilo-mode",m);}catch(e){}try{window.__WHILO_MODE__=m;}catch(e){}}}catch(e){}try{window.__whiloBootErrors=window.__whiloBootErrors||[];function msgOf(v){try{if(!v)return "Unknown startup error";if(typeof v==="string")return v;if(v.message)return String(v.message);return String(v);}catch(e){return "Unknown startup error";}}function showBootIssue(msg,src,force){try{if(window.__whiloBootShown)return;var root=document.getElementById("root");var hasLogin=root&&root.querySelector(".account-login,.account-login-screen,[data-account-login]");var hasApp=root&&root.querySelector(".conversation,.sidebar,.server-rail,.web-app-frame,.workspace,.chat,.diagram-view,.app-frame");if(!force && (hasLogin||hasApp)) return;window.__whiloBootShown=true;var w=document.getElementById("__whilo-boot-fallback");if(!w){w=document.createElement("div");w.id="__whilo-boot-fallback";w.setAttribute("style","position:fixed;inset:0;z-index:2147483647;display:flex;align-items:flex-end;justify-content:center;padding:16px;background:rgba(8,11,18,.72);backdrop-filter:blur(6px);color:#e8eefc;font-family:Inter,ui-sans-serif,system-ui,-apple-system,Segoe UI,sans-serif");w.innerHTML='<div style="max-width:760px;width:100%;background:#121826;border:1px solid rgba(255,255,255,.14);border-radius:18px;padding:18px;box-shadow:0 24px 70px rgba(0,0,0,.5)"><div style="font-size:17px;font-weight:800;margin:0 0 6px">Whilo web n\xE3o terminou de carregar</div><div style="color:#b7c4dd;font-size:13px;line-height:1.55;margin:0 0 12px">Se a p\xE1gina ficar cinza/em branco, normalmente \xE9 cache antigo, service worker, extens\xE3o ou falha ao carregar scripts/assets. Use \u201CReload\u201D. Se persistir, \u201CClear site data & reload\u201D limpa SW/cache/storage deste dom\xEDnio (pode exigir novo login).</div><pre id="__whilo-boot-msg" style="margin:0 0 12px;white-space:pre-wrap;word-break:break-word;background:#0b101a;border:1px solid rgba(255,255,255,.08);border-radius:12px;padding:10px;color:#ffd1d1;font-size:12px;line-height:1.45;max-height:140px;overflow:auto"></pre><div style="display:flex;gap:10px;flex-wrap:wrap"><button id="__whilo-boot-reload" type="button" style="appearance:none;border:0;border-radius:10px;padding:10px 14px;font-weight:700;cursor:pointer;background:#2b6cff;color:#fff">Reload</button><button id="__whilo-boot-reset" type="button" style="appearance:none;border:1px solid rgba(255,255,255,.18);border-radius:10px;padding:10px 14px;font-weight:700;cursor:pointer;background:#161d2d;color:#fff">Clear site data & reload</button><a href="/app?mode=pets" style="display:inline-flex;align-items:center;border:1px solid rgba(255,255,255,.18);border-radius:10px;padding:10px 14px;font-weight:700;color:#fff;text-decoration:none;background:#161d2d">Open /app?mode=pets</a><a href="/app?mode=dots" style="display:inline-flex;align-items:center;border:1px solid rgba(255,255,255,.18);border-radius:10px;padding:10px 14px;font-weight:700;color:#fff;text-decoration:none;background:#161d2d">Open /app?mode=dots</a></div><div style="margin-top:10px;color:#93a4c4;font-size:12px;line-height:1.5">Outras causas comuns: extens\xF5es/adblock, bloqueio de rede a api.whilo.onerall.com ou /assets, navegador desatualizado, storage/cookies bloqueados. Teste em janela an\xF4nima/sem extens\xF5es.</div></div>';(document.body||document.documentElement).appendChild(w);var rb=document.getElementById("__whilo-boot-reload");if(rb)rb.onclick=function(){location.reload();};var rs=document.getElementById("__whilo-boot-reset");if(rs)rs.onclick=function(){(async function(){try{if("serviceWorker" in navigator){var regs=await navigator.serviceWorker.getRegistrations();for(var i=0;i<regs.length;i++){try{await regs[i].unregister();}catch(e){}}}if(window.caches&&caches.keys){var keys=await caches.keys();for(var j=0;j<keys.length;j++){try{await caches.delete(keys[j]);}catch(e){}}}try{localStorage.clear();}catch(e){}try{sessionStorage.clear();}catch(e){}}finally{location.reload();}})();};}}var pre=document.getElementById("__whilo-boot-msg");if(pre)pre.textContent=msgOf(msg)+(src?"\\n"+msgOf(src):"");}catch(e){}}window.addEventListener("error",function(e){try{var msg=e&&e.message?e.message:String(e||"error");var src=e&&e.filename?(e.filename+":"+(e.lineno||0)+":"+(e.colno||0)):"";window.__whiloBootErrors.push(msg);if(/ChunkLoadError|Loading chunk|Failed to fetch dynamically imported module|Importing a module script failed|NS_ERROR_CORRUPTED_CONTENT|SyntaxError/i.test(String(msg)+" "+String(src)))showBootIssue(msg,src,true);}catch(_){ }},true);window.addEventListener("unhandledrejection",function(e){try{var r=e&&e.reason;var msg=msgOf(r);var src=(r&&r.stack)?String(r.stack).split("\\n").slice(0,3).join("\\n"):"";window.__whiloBootErrors.push(msg);if(/ChunkLoadError|Loading chunk|Failed to fetch dynamically imported module|Importing a module script failed/i.test(String(msg)+" "+String(src)))showBootIssue(msg,src,true);}catch(_){ }});function bootLooksStuck(){try{var root=document.getElementById("root");if(!root)return false;var loading=root.querySelector(".app-loading");var hasLogin=root.querySelector(".account-login,.account-login-screen,[data-account-login],form");var hasApp=root.querySelector(".conversation,.sidebar,.server-rail,.web-app-frame,.workspace,.chat,.diagram-view,.app-frame,.server-connection-notice");if(hasLogin||hasApp) return false;var text=(root.innerText||"").replace(/\\s+/g," ").trim();return !!(loading || text.length<60);}catch(e){return false;}}setTimeout(function(){try{if(bootLooksStuck())showBootIssue("The app shell did not finish starting in time.",(window.__whiloBootErrors&&window.__whiloBootErrors[0])||"No script error captured. Isso pode ser cache/SW antigo, asset bloqueado, extens\xE3o, ou falha de bootstrap/auth.",false);}catch(_){ }},18000);}catch(e){}})();<\/script>`;
  const noscript = '<noscript><div style="position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;padding:24px;background:#0b0f17;color:#e8eefc;font-family:Inter,ui-sans-serif,system-ui,-apple-system,Segoe UI,sans-serif"><div style="max-width:720px;background:#121826;border:1px solid rgba(255,255,255,.12);border-radius:18px;padding:22px"><div style="font-size:18px;font-weight:800;margin-bottom:8px">JavaScript necess\xE1rio</div><div style="color:#b7c4dd;line-height:1.55">Whilo web precisa de JavaScript para iniciar. Ative o JavaScript e recarregue <a href="/app" style="color:#7dd3fc">/app</a>. Para modo Pets/Dots use <a href="/app?mode=pets" style="color:#7dd3fc">/app?mode=pets</a> ou <a href="/app?mode=dots" style="color:#7dd3fc">/app?mode=dots</a>.</div></div></div></noscript>';
  let out = html;
  if (mode) {
    out = out.replace(/<html\b([^>]*)>/i, (m, attrs) => {
      if (/data-whilo-mode=/i.test(attrs)) return m.replace(/data-whilo-mode=(['"]).*?\1/i, `data-whilo-mode="${mode}"`);
      return `<html${attrs} data-whilo-mode="${mode}">`;
    });
  }
  if (out.includes("</head>")) out = out.replace("</head>", boot + "</head>");
  else if (out.includes("<head>")) out = out.replace("<head>", "<head>" + boot);
  else out = boot + out;
  if (out.includes("</body>")) out = out.replace("</body>", noscript + "</body>");
  else out = out + noscript;
  return out;
}
__name(injectAppBoot, "injectAppBoot");
async function appPage(request, incoming, path, env) {
  const res = await proxy(request, incoming, path, env);
  const ct = res.headers.get("content-type") || "";
  if (!ct.includes("text/html")) return res;
  let html = await res.text();
  const requestedMode = normalizeAppMode(incoming.searchParams.get("mode"));
  html = injectAppBoot(html, requestedMode);
  const h = new Headers(res.headers);
  h.set("cache-control", "no-store, no-cache, must-revalidate");
  h.set("pragma", "no-cache");
  h.set("expires", "0");
  h.set("x-whilo-edge", "app-shell-v2");
  if (requestedMode) h.set("x-whilo-mode-requested", requestedMode);
  return new Response(html, { status: res.status, headers: h });
}
__name(appPage, "appPage");
function killServiceWorker() {
  const body = "self.addEventListener('install',e=>{self.skipWaiting();});self.addEventListener('activate',e=>{e.waitUntil((async()=>{try{const ks=await caches.keys();await Promise.all(ks.map(k=>caches.delete(k)));}catch(e){}try{await self.registration.unregister();}catch(e){}})());});";
  return new Response(body, {
    status: 200,
    headers: {
      "content-type": "application/javascript; charset=utf-8",
      "cache-control": "no-store, no-cache, must-revalidate, max-age=0",
      "pragma": "no-cache",
      "expires": "0",
      "service-worker-allowed": "/",
      "x-content-type-options": "nosniff",
      "clear-site-data": '"cache", "storage"'
    }
  });
}
__name(killServiceWorker, "killServiceWorker");
var index_default = {
  async fetch(request, env) {
    const incoming = new URL(request.url);
    let path = incoming.pathname;
    if (path === "/sw.js" || path === "/service-worker.js") return killServiceWorker();
    if (path === "/robots.txt") {
      const body = [
        "User-agent: *",
        "Allow: /",
        "Disallow: /app",
        "Disallow: /app/",
        "Disallow: /v1/",
        "Disallow: /api/",
        "Disallow: /app-preview",
        "Sitemap: https://whilo.onerall.com/sitemap.xml",
        ""
      ].join("\n");
      return new Response(body, {
        headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600", "x-content-type-options": "nosniff" }
      });
    }
    if (path === "/sitemap.xml") {
      const urls = [
        ["https://whilo.onerall.com/", "daily", "1.0"],
        ["https://whilo.onerall.com/pricing", "weekly", "0.9"],
        ["https://whilo.onerall.com/download", "weekly", "0.9"],
        ["https://whilo.onerall.com/cloud", "weekly", "0.8"]
      ];
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(([loc, freq, pr]) => `  <url><loc>${loc}</loc><changefreq>${freq}</changefreq><priority>${pr}</priority></url>`).join("\n")}
</urlset>
`;
      return new Response(xml, {
        headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=3600", "x-content-type-options": "nosniff" }
      });
    }
    if (path === "/pricing" || path === "/pricing/") return pricingPage(request, incoming, "/pricing");
    if (path === "/download" || path === "/download/") return htmlPage(DOWNLOAD_PAGE);
    if (path === "/cloud" || path === "/cloud/" || path === "/cloud-computer" || path === "/computers") return htmlPage(CLOUD_PAGE);
    if (path === "/pets" || path === "/pets/" || path === "/whilo-pets" || path.startsWith("/pets/")) {
      const headers = new Headers({ location: "/app" });
      headers.append("set-cookie", `${SURFACE_COOKIE}=; Path=/; SameSite=Lax; Max-Age=0; Secure`);
      return new Response(null, { status: 301, headers });
    }
    // Surface routing: Dots is the Whilo workspace preview (the polished build with
    // the full sidebar experience) served at /app/dots; Pets is the container app.
    // /dots redirects to the canonical /app/dots. The whilo-surface cookie keeps a
    // real-Dots session on the account origin for its assets, API and navigations.
    const mode = incoming.searchParams.get("mode");
    const isDoc = request.method === "GET" || request.method === "HEAD";
    const dotsEntry = path === "/app/dots" || path.startsWith("/app/dots/") || path === "/dots" || path.startsWith("/dots/");
    const petsEntry = mode === "pets" || path === "/app/pets" || path.startsWith("/app/pets/");
    const dotsSession = surfaceCookieValue(request) === "dots";
    if (dotsEntry) {
      if (isDoc) return surfaceRedirect(request, "dots");
      return dotsPage(request, incoming, env);
    }
    if (mode === "dots" && isDoc && (path === "/app" || path === "/app/")) {
      return surfaceRedirect(request, "dots");
    }
    if (dotsSession && !petsEntry) {
      const res = await proxy(request, incoming, path, env, API_ORIGIN);
      const ct = res.headers.get("content-type") || "";
      if (isDoc && ct.includes("text/html")) {
        const html = dotsDocumentHtml(await res.text(), false);
        const headers = new Headers();
        for (const [name, value] of res.headers.entries()) {
          if (name.toLowerCase() !== "set-cookie") headers.set(name, value);
        }
        const cookies = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
        const single = res.headers.get("set-cookie");
        for (const cookie of cookies.length ? cookies : single ? [single] : []) headers.append("set-cookie", cookie);
        headers.delete("content-length");
        headers.set("cache-control", "no-store, no-cache, must-revalidate");
        return new Response(html, { status: res.status, statusText: res.statusText, headers });
      }
      return withSurfaceCookie(res, request, "dots");
    }
    if (petsEntry) {
      const res = path === "/app" || path === "/app/" ? await appPage(request, incoming, path, env) : await proxy(request, incoming, path, env);
      return withSurfaceCookie(res, request, "pets");
    }
    if (path === "/login" || path.startsWith("/login/")) path = "/app";
    if ((path === "/app" || path === "/app/") && request.method === "GET") {
      return appPage(request, incoming, path, env);
    }
    if ((path === "/app-preview" || path.startsWith("/app-preview/")) && request.method === "GET") {
      return appPreview(request);
    }
    if (path === "/clone" || path.startsWith("/clone/")) {
      if (request.method === "GET") return landing(request);
      path = "/";
    }
    if (path === "/" && request.method === "GET") return landing(request);
    return proxy(request, incoming, path, env);
  }
};
export {
  index_default as default
};
//# sourceMappingURL=index.js.map
