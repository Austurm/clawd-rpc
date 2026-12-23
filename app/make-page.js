// Rebuilds ../index.html (the GitHub Pages list of every animation) from states.js and manifest.json.
// Run after changing states.js: node make-page.js
const fs = require('fs'), path = require('path');
const { LABEL, IDLE, HIDDEN } = require('./states'), M = require('./manifest.json');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const all = Object.keys(M).sort();
const group = s => LABEL[s] ? 'used' : IDLE[s] ? 'idle' : 'hidden';
const GROUPS = {
  used: ['Used', 'Shows when Claude does something specific.'],
  idle: ['Idle', 'Shuffled after Claude has been quiet for a minute. On December 31 they count down to midnight, and on January 1 there are fireworks.'],
  hidden: ['Not shown', 'Don’t match anything Claude does, so they never appear.'],
};
const status = s => LABEL[s] || IDLE[s] || 'Never shown';
const count = g => all.filter(s => group(s) === g).length;

// An animation as a <picture>: visitors who ask for reduced motion get the still first frame instead of the GIF.
const pic = (name, v, attrs) => `<picture><source media="(prefers-reduced-motion: reduce)" srcset="v3/still/${esc(name)}-${v}.png"><img ${attrs} src="v3/${esc(name)}-${v}.gif"></picture>`;

const tile = s => {
  const n = M[s], g = group(s);
  const variants = n > 1 ? `<div class="variants" role="group" aria-label="Variants of ${esc(s)}">${
    Array.from({ length: n }, (_, i) => `<button type="button" data-v="${i + 1}" aria-pressed="${i === 0}" tabindex="${i === 0 ? 0 : -1}" aria-label="Variant ${i + 1}">${i + 1}</button>`).join('')}</div>` : '';
  return `<li class="tile" data-group="${g}" data-name="${esc(s)}" data-text="${esc(status(s).toLowerCase())}">
<div class="card">${pic(s, 1, `loading="lazy" width="512" height="170" alt="${esc(s)} animation"`)}
<div class="playing">Playing</div><strong>Clawd</strong><span>${esc(status(s))}</span></div>
<div class="meta"><code>${esc(s)}</code>${variants}</div></li>`;
};

// States the hero card cycles through: a believable Claude Code session.
const HERO = ['session-start', 'thinking', 'reading', 'writing', 'testing', 'tests-pass', 'git-commit', 'git-push', 'done', 'idle-walk']
  .filter(s => M[s]).map(s => ({ s, t: status(s) }));

// The "try it" buttons: real Claude Code events, run through the real states.js in the visitor's browser.
const TRY = [
  ['Send a prompt', { hook_event_name: 'UserPromptSubmit', prompt: 'hi' }],
  ['Edit a file', { hook_event_name: 'PreToolUse', tool_name: 'Edit', tool_input: { file_path: 'app.js' } }],
  ['Read a PDF', { hook_event_name: 'PreToolUse', tool_name: 'Read', tool_input: { file_path: 'a.pdf' } }],
  ['Search the web', { hook_event_name: 'PreToolUse', tool_name: 'WebSearch' }],
  ['Start a subagent', { hook_event_name: 'PreToolUse', tool_name: 'Agent' }],
  ['Finish', { hook_event_name: 'Stop' }],
];

const filters = ['all', 'used', 'idle', 'hidden'].map(g =>
  `<button type="button" data-filter="${g}" aria-pressed="${g === 'used'}">${g === 'all' ? 'Everything' : GROUPS[g][0]} <span>${g === 'all' ? all.length : count(g)}</span></button>`).join('');

const INSTALL = 'claude plugin install clawd-rpc --marketplace Austurm/clawd-rpc';

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Clawd on your Discord status: every animation</title>
<meta name="description" content="Every Clawd animation the Clawd Discord Rich Presence for Claude Code can show, and the status text that goes with it.">
<link rel="preload" href="fonts/silkscreen-700.woff2" as="font" type="font/woff2" crossorigin>
<style>
/* Fonts are served from this repo (SIL Open Font License, see fonts/), so visitors' browsers don't contact Google. */
@font-face{font-family:"Atkinson Hyperlegible";font-weight:400;font-display:swap;src:url(fonts/atkinson-400.woff2) format("woff2")}
@font-face{font-family:"Atkinson Hyperlegible";font-weight:700;font-display:swap;src:url(fonts/atkinson-700.woff2) format("woff2")}
@font-face{font-family:Silkscreen;font-weight:700;font-display:swap;src:url(fonts/silkscreen-700.woff2) format("woff2")}
:root{color-scheme:dark light;
  /* Night ink ramp: page, raised surface, Discord card, hairline; three text roles; one periwinkle accent. */
  --page:#151823;--surface:#1D2130;--card:#232428;--line:rgb(220 227 242 / .09);
  --text:#E6EAF4;--text-2:#A3ABC4;--text-3:#8A93AE;--accent:#8F9BFF;
  --card-text:#DBDEE1;--card-dim:#949BA4;--r:8px;--hover:#262B3C;--pressed-count:#5A6382}
/* Day ink: the same ramp, inverted, for visitors whose system is set to light. */
@media (prefers-color-scheme:light){:root{--page:#F3F5FA;--surface:#FFFFFF;--line:rgb(27 33 64 / .12);--text:#1B2140;--text-2:#4A5372;--text-3:#5B6482;--accent:#3F4BC2;--hover:#E6E9F2;--pressed-count:#AEB6D6}}
*{box-sizing:border-box}
html{background:var(--page);color:var(--text);font:17px/1.55 "Atkinson Hyperlegible",system-ui,sans-serif}
body{margin:0}
a{color:var(--accent);text-underline-offset:3px}
:focus-visible{outline:2px solid var(--accent);outline-offset:3px}
.wrap{max-width:1180px;margin:0 auto;padding:0 24px}

header{padding:64px 0 48px;display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:48px;align-items:center}
h1{font:700 clamp(40px,6.4vw,76px)/1.02 Silkscreen,monospace;margin:0 0 20px;letter-spacing:-.01em}
.lede{font-size:19px;max-width:34em;margin:0 0 24px;color:var(--text-2)}
.lede strong{color:var(--text);font-weight:400}
.install{display:flex;align-items:center;gap:12px;max-width:34em;background:var(--surface);border:1px solid var(--line);border-radius:16px;padding:8px 8px 8px 16px}
.install code{flex:1;min-width:0;font-size:15px;line-height:1.5}
.install span{white-space:nowrap}
.install button{font:inherit;font-size:16px;min-width:88px;background:var(--text);color:var(--page);border:0;border-radius:var(--r);padding:12px 16px;cursor:pointer;transition:background-color .15s ease}
.install button:hover{background:var(--text-2)}
.small{margin:16px 0 0;font-size:14px;color:var(--text-3)}

/* The hero is one big Discord activity card, cycling through a real session. Depth from a hairline, not a shadow. */
.hero{background:var(--card);color:var(--card-text);border:1px solid var(--line);border-radius:16px;padding:24px}
.hero .playing{font-size:14px;font-weight:400;color:var(--card-dim);margin-bottom:16px}
.hero img{display:block;width:100%;height:auto;aspect-ratio:3/1;object-fit:cover;background:#2B2D31;border-radius:8px;image-rendering:pixelated;margin-bottom:16px}
.hero strong{display:block;font-size:22px;color:#F2F3F5}
.hero .status{display:block;font-size:17px;min-height:1.6em}
.hero .time{display:block;margin-top:4px;font-size:14px;color:#3BA55C;font-variant-numeric:tabular-nums}

.try{margin-top:20px}
.try label{display:block;margin-bottom:8px}
.try .row{display:flex;gap:8px}
.try input{font:inherit;font-size:16px;flex:1;min-width:0;padding:8px 16px;border-radius:var(--r);border:1px solid var(--line);background:var(--surface);color:var(--text)}
.try input::placeholder{color:var(--text-3)}
.try button{font:inherit;font-size:15px;border:1px solid var(--line);background:var(--surface);color:var(--text);padding:8px 16px;border-radius:var(--r);cursor:pointer;transition:background-color .15s ease}
.try button:hover{background:var(--hover)}
.try .events{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}
.bar{position:sticky;top:0;z-index:2;background:var(--page);padding:12px 0;border-bottom:1px solid var(--line);display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.bar button{font:inherit;font-size:15px;border:1px solid var(--line);background:var(--surface);color:var(--text);padding:8px 16px;border-radius:var(--r);cursor:pointer;transition:background-color .15s ease,color .15s ease}
.bar button:hover{background:var(--hover)}
.bar button span{color:var(--text-3);margin-left:4px;font-variant-numeric:tabular-nums}
.bar button[aria-pressed="true"]{background:var(--text);border-color:var(--text);color:var(--page)}
.bar button[aria-pressed="true"] span{color:var(--pressed-count)}
.bar input{font:inherit;font-size:15px;margin-left:auto;min-width:min(260px,100%);padding:8px 16px;border-radius:var(--r);border:1px solid var(--line);background:var(--surface);color:var(--text)}
.bar input::placeholder{color:var(--text-3)}
.note{margin:24px 0 16px;color:var(--text-2)}

.grid{list-style:none;margin:0 0 72px;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:24px 16px}
.tile[hidden]{display:none}
.card{background:var(--card);color:var(--card-text);border:1px solid var(--line);border-radius:12px;padding:12px 16px 16px}
.card .playing{font-size:12px;font-weight:400;color:var(--card-dim);margin:12px 0 0}
/* The art is a 3:1 scene centred in a square GIF: crop to the scene so it fills the card. */
.card img{display:block;width:100%;height:auto;aspect-ratio:3/1;object-fit:cover;background:#2B2D31;border-radius:4px;image-rendering:pixelated}
.card strong{display:block;color:#F2F3F5;font-size:15px}
.card span{display:block;font-size:14px;line-height:1.4}
.tile[data-group="hidden"] .card img{opacity:.4}
.meta{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 4px 0}
.meta code{font-size:13px;color:var(--text-3)}
.variants{display:flex;gap:4px;flex-wrap:wrap}
.variants button{font:inherit;font-size:12px;min-width:28px;height:28px;border:1px solid var(--line);background:var(--surface);color:var(--text-2);border-radius:var(--r);cursor:pointer;font-variant-numeric:tabular-nums;transition:background-color .15s ease,color .15s ease}
.variants button:hover{color:var(--text)}
.variants button[aria-pressed="true"]{background:var(--text);color:var(--page);border-color:var(--text)}
.empty{margin:0 0 72px;color:var(--text-2)}

footer{border-top:1px solid var(--line);padding:32px 0 48px;font-size:14px;color:var(--text-3)}
footer p{max-width:70ch;margin:0 0 8px}

@media (max-width:820px){header{grid-template-columns:1fr;padding-top:40px;gap:32px}.bar{position:static}.bar input{margin-left:0;flex:1}}
.sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
picture{display:block}
</style>
</head>
<body>
<div class="wrap">
<header>
  <div>
    <h1>Clawd on your Discord status</h1>
    <p class="lede">While you use <strong>Claude Code</strong>, your Discord profile shows what Claude is doing, with one of ${all.length} pixel animations. Below is every one of them and the text Discord shows next to it.</p>
    <div class="install"><code id="command">${INSTALL.split(' ').map(w => `<span>${w}</span>`).join(' ')}</code><button type="button" id="copy">Copy</button></div>
    <p class="small">Run it in a terminal, then start Claude Code. Free and open source. Needs Node.js and the Discord desktop app. <a href="https://github.com/Austurm/clawd-rpc#set-it-up">Setup guide and other ways to install</a></p>
    <p class="sr-only" role="status" id="copy-said"></p>
  </div>
  <div>
  <div class="hero" role="group" aria-label="Example Discord status">
    <div class="playing">Playing</div>
    ${pic(HERO[0].s, 1, `id="hero-img" alt="Clawd animation for ${esc(HERO[0].t)}" width="512" height="170"`)}
    <strong>Clawd</strong><span class="status" id="hero-status">${esc(HERO[0].t)}</span><span class="time" id="hero-time">00:00 elapsed</span>
  </div>
  <form class="try" id="try">
    <label for="cmd">Try it: type a command Claude might run, or pick something it does.</label>
    <div class="row"><input id="cmd" placeholder="npm test" autocomplete="off" autocapitalize="off" spellcheck="false"><button>Run</button></div>
    <div class="events">${TRY.map(([t], i) => `<button type="button" data-try="${i}">${t}</button>`).join('')}</div>
    <p class="small">Nothing really runs. This page uses the same code that picks your Discord status.</p>
    <p class="sr-only" role="status" id="try-said"></p>
  </form>
  </div>
</header>

<main>
<h2 class="sr-only">Animations</h2>
<div class="bar" role="toolbar" aria-label="Filter animations">${filters}
  <button type="button" id="pause">Pause animations</button>
  <input type="search" id="q" placeholder="Search, like git or tests" aria-label="Search animations by name or status text">
</div>
<p class="note" id="note">${GROUPS.used[1]}</p>
<ul class="grid" id="grid">
${all.map(tile).join('\n')}
</ul>
<p class="empty" id="empty" hidden>No animation matches that search. Try a shorter word, or switch to Everything.</p>
</main>
</div>
<footer><div class="wrap">
  <p>Animations from <a href="https://codechrisb.github.io/MyClawd/">MyClawd</a> by codechrisb, free to use for fun and non-commercial projects, and edited here to fit Discord. The program (MIT License) and setup steps are on <a href="https://github.com/Austurm/clawd-rpc">GitHub</a>.</p>
  <p>Clawd, Claude and Claude Code are Anthropic\u2019s names and marks. This is a non-commercial fan project, not affiliated with, endorsed or sponsored by Anthropic. If Anthropic or codechrisb wants anything changed or removed, <a href="https://github.com/Austurm/clawd-rpc/issues">open an issue</a>.</p>
</div></footer>

<script>
// Paused (the button, or reduced motion): every animation shows its still first frame and the header card stops cycling.
let paused = matchMedia('(prefers-reduced-motion: reduce)').matches;
function art(p, file) { const f = 'v3/' + (paused ? 'still/' + file + '.png' : file + '.gif'); p.querySelector('source').srcset = f; p.querySelector('img').src = f; }
const pauseBtn = document.getElementById('pause');
const label = () => { pauseBtn.textContent = paused ? 'Play animations' : 'Pause animations'; };
pauseBtn.addEventListener('click', () => {
  paused = !paused; label();
  // The file name without folder or extension, e.g. "agents-3" (no regex: this script lives inside a template literal).
  document.querySelectorAll('picture').forEach(p => { const src = p.querySelector('img').getAttribute('src'), f = src.slice(src.lastIndexOf('/') + 1); art(p, f.slice(0, f.lastIndexOf('.'))); });
});
label();
const NOTES = ${JSON.stringify(Object.fromEntries(Object.entries(GROUPS).map(([k, v]) => [k, v[1]])))};
NOTES.all = 'Every animation in the set, whether it\\u2019s used or not.';
let filter = 'used';
const tiles = [...document.querySelectorAll('.tile')], q = document.getElementById('q');
function apply() {
  const term = q.value.trim().toLowerCase(); let shown = 0;
  for (const t of tiles) {
    const ok = (filter === 'all' || t.dataset.group === filter) && (!term || t.dataset.name.includes(term) || t.dataset.text.includes(term));
    t.hidden = !ok; if (ok) shown++;
  }
  document.getElementById('empty').hidden = shown > 0;
  document.getElementById('note').textContent = NOTES[filter];
}
document.querySelectorAll('[data-filter]').forEach(b => b.addEventListener('click', () => {
  filter = b.dataset.filter;
  document.querySelectorAll('[data-filter]').forEach(x => x.setAttribute('aria-pressed', x === b));
  apply();
}));
q.addEventListener('input', apply);
document.getElementById('grid').addEventListener('click', e => {
  const b = e.target.closest('.variants button'); if (!b) return;
  const tile = b.closest('.tile');
  art(tile.querySelector('picture'), tile.dataset.name + '-' + b.dataset.v);
  tile.querySelectorAll('.variants button').forEach(x => { x.setAttribute('aria-pressed', x === b); x.tabIndex = x === b ? 0 : -1; });
});
// One tab stop per animation: arrow keys move between its variants.
document.getElementById('grid').addEventListener('keydown', e => {
  const b = e.target.closest('.variants button'); if (!b || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
  const all = [...b.parentElement.children], step = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1;
  const next = all[(all.indexOf(b) + step + all.length) % all.length];
  e.preventDefault(); next.focus(); next.click();
});
apply();

document.getElementById('copy').addEventListener('click', async e => {
  const b = e.currentTarget, command = document.getElementById('command');
  // No clipboard access (an old or locked-down browser): select the command, so the visitor can copy it.
  try { await navigator.clipboard.writeText(command.textContent); b.textContent = 'Copied'; }
  catch { getSelection().selectAllChildren(command); b.textContent = 'Selected'; }
  document.getElementById('copy-said').textContent = b.textContent;
  setTimeout(() => { b.textContent = 'Copy'; document.getElementById('copy-said').textContent = ''; }, 2000);
});

// Hero: step through a session every 4 seconds, like the real status. Holds still while paused.
const HERO = ${JSON.stringify(HERO)};
const img = document.getElementById('hero-img'), st = document.getElementById('hero-status'), tm = document.getElementById('hero-time');
const t0 = Date.now();
setInterval(() => { const s = Math.floor((Date.now() - t0) / 1000); tm.textContent = String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0') + ' elapsed'; }, 1000);
let hi = 0, trying = false;
setInterval(() => { if (paused || trying) return; hi = (hi + 1) % HERO.length; art(img.parentElement, HERO[hi].s + '-1'); img.alt = 'Clawd animation for ' + HERO[hi].t; st.textContent = HERO[hi].t; }, 4000);

// Try it: the program's own states.js, inlined when this page is built.
const { stateFor, LABEL } = (() => { const module = {}, require = () => ({ basename: p => p.split('/').pop() });
${fs.readFileSync(path.join(__dirname, 'states.js'), 'utf8')}
return module.exports; })();
const COUNT = ${JSON.stringify(Object.fromEntries(Object.keys(LABEL).map(s => [s, M[s]])))}, TRY = ${JSON.stringify(TRY.map(t => t[1]))};
function show(e) {
  const s = stateFor(e); trying = true; // the visitor is driving now: stop the example session
  art(img.parentElement, s + '-' + (1 + Math.floor(Math.random() * COUNT[s])));
  img.alt = 'Clawd animation for ' + LABEL[s]; st.textContent = LABEL[s]; document.getElementById('try-said').textContent = 'Status: ' + LABEL[s];
}
document.getElementById('try').addEventListener('submit', e => { e.preventDefault();
  const c = document.getElementById('cmd'); show({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: c.value.trim() || c.placeholder } }); });
document.querySelectorAll('[data-try]').forEach(b => b.addEventListener('click', () => show(TRY[b.dataset.try])));
</script>
</body>
</html>
`;
fs.writeFileSync(path.join(__dirname, '..', 'index.html'), html);
console.log(`index.html written: ${all.length} states`);
