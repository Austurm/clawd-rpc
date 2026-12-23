#!/usr/bin/env node
// Claude Code -> Discord Rich Presence with Clawd GIFs. Zero deps.
//   node clawd-rpc.js hook     (Claude Code hook: reads event JSON on stdin)
//   node clawd-rpc.js daemon   (started automatically by the first hook)
//   node clawd-rpc.js status   (is it running, is Discord connected, what was last sent)
const fs = require('fs'), net = require('net'), http = require('http'), path = require('path'), { spawn } = require('child_process');
const cfg = require('./config.json');
const PORT = +process.env.CLAWD_PORT || 47123, IDLE_AFTER = +process.env.CLAWD_IDLE_AFTER || 60000, MIN_GAP = +(process.env.CLAWD_GAP ?? 4000); // Discord allows ~5 updates / 20s

const { stateFor, LABEL, IDLE, isHidden, makeTracker, SETTLES, newYear } = require('./states');
const MANIFEST = require('./manifest.json');
const IDLE_POOL = Object.keys(IDLE).filter(s => MANIFEST[s]);
// Mac, Linux and npm installs (claude.exe never seen): clear the status and quit after this long with no Claude Code
// events. Where claude.exe is seen, the status stays until Claude closes, so the idle shuffle keeps playing.
const QUIT_AFTER = +(process.env.CLAWD_QUIT_AFTER ?? 10 * 60000);
const REPLY_WAIT = +process.env.CLAWD_REPLY_WAIT || 5000; // Discord answers every message; silence this long = a dead connection
const IDLE_SHUFFLE = +process.env.CLAWD_SHUFFLE || 30000;
const pick = a => a[Math.floor(Math.random() * a.length)];
const variant = s => `${s}-${1 + Math.floor(Math.random() * MANIFEST[s])}`;
// When this copy last changed. A hook from a newer copy makes an older daemon hand over, so an update applies by itself.
// ctime, not mtime: files from a ZIP keep the release's date, which can be older than an edited config.json.
const BUILT = Math.max(...['clawd-rpc.js', 'states.js', 'manifest.json', 'config.json'].map(f => fs.statSync(path.join(__dirname, f)).ctimeMs));

// Requests must carry this header: browsers can't add it without a CORS preflight, which the daemon never grants.
const HEADERS = { 'x-clawd': '1', 'content-type': 'application/json' };
function post(body, cb) {
  const r = http.request({ host: '127.0.0.1', port: PORT, method: 'POST', headers: HEADERS, timeout: 1500 }, res => { res.resume(); cb(res.statusCode === 204); });
  r.on('error', () => cb(false)).on('timeout', () => r.destroy()); r.end(body);
}

if (process.argv[2] === 'hook') {
  const t = Date.now(); // event time: async hooks can finish out of order
  let raw = ''; process.stdin.on('data', d => raw += d).on('end', () => {
    let e = {}; try { e = JSON.parse(raw); } catch {}
    const state = stateFor(e); if (!state) return;
    const body = JSON.stringify({ state, t, ev: e.hook_event_name, aid: e.agent_id, sid: e.session_id, built: BUILT });
    post(body, ok => { if (ok || state === 'quit') return;
      // No daemon yet: start one and hand it this event directly, so nothing waits. It runs in the home folder: Windows
      // doesn't let anyone rename or delete the folder a program runs in, and that would be the user's project.
      spawn(process.execPath, [__filename, 'daemon', body], { cwd: require('os').homedir(), detached: true, stdio: 'ignore', windowsHide: true }).unref(); });
  });
} else if (process.argv[2] === 'daemon') daemon();
else if (process.argv[2] === 'status') status();

function status() {
  const ago = t => t ? `${Math.round((Date.now() - t) / 1000)}s ago` : 'never';
  http.get({ host: '127.0.0.1', port: PORT, headers: HEADERS, timeout: 1500 }, res => {
    let b = ''; res.on('data', d => b += d).on('end', () => {
      let s; try { s = JSON.parse(b); } catch { return console.log(`Port ${PORT} is taken by another program or an older Clawd. Restart Claude Code, or see CLAWD_PORT in the README.`); }
      console.log(`Program:   running (PID ${s.pid}), last Claude Code event ${ago(s.lastEvent)}`);
      console.log(`Discord:   ${s.connected ? 'connected' : 'not connected (is the Discord app open?)'}, last answer ${ago(s.lastReply)}`);
      console.log(`Last sent: ${s.sent ? `"${s.sent}" ${ago(s.lastSent)}` : 'nothing yet'}`);
      if (s.error) console.log(`Discord refused it: ${s.error}`);
    });
  }).on('timeout', function () { this.destroy(new Error('timeout')); })
    .on('error', e => console.log(e.code === 'ECONNREFUSED' ? 'Program:   not running (it starts with the next Claude Code event)' : `Program:   not answering (${e.message})`));
}

function daemon() {
  let sock = null, ready = false, cur = { state: 'session-start' }, img = 'session-start-1', lastSent = 0, timer, idleTimer;
  let lastReply = 0, sent = '', error = ''; // for the status command
  let start = Date.now(), lastEvent = Date.now(); // start: Discord's elapsed timer, counts the whole session
  if (QUIT_AFTER) setInterval(() => { if (!sawClaude && Date.now() - lastEvent > QUIT_AFTER) shutdown(); }, Math.min(60000, QUIT_AFTER));
  // Poll known claude.exe PIDs with signal 0 every 250ms (microseconds each). tasklist (~100ms) runs every 5s
  // to find new Claude windows, or at once when no known PID is left.
  let sawClaude = false, pids = new Set(), scanning = false, lastScan = 0;
  const alive = pid => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
  const scan = cb => { scanning = true;
    require('child_process').exec('tasklist /FI "IMAGENAME eq claude.exe" /FO CSV /NH', { windowsHide: true }, (err, out) => {
      scanning = false;
      if (!err) for (const m of out.matchAll(/"claude\.exe","(\d+)"/gi)) pids.add(+m[1]);
      if (pids.size) sawClaude = true;
      cb();
    });
  };
  const loop = () => {
    for (const p of pids) if (!alive(p)) pids.delete(p);
    const now = Date.now();
    if (scanning) return setTimeout(loop, 250);
    if (now - lastScan > 5000 || (pids.size === 0 && sawClaude)) {
      lastScan = now;
      return scan(() => { if (sawClaude && pids.size === 0) return shutdown(); setTimeout(loop, 250); });
    }
    setTimeout(loop, 250);
  };
  const frame = (op, d) => { const j = Buffer.from(JSON.stringify(d)); const h = Buffer.alloc(8); h.writeInt32LE(op, 0); h.writeInt32LE(j.length, 4); return Buffer.concat([h, j]); };
  const base = process.env.XDG_RUNTIME_DIR || process.env.TMPDIR || '/tmp', ten = f => Array.from({ length: 10 }, (_, i) => f(i));
  const PIPES = process.platform === 'win32' ? ten(i => `\\\\?\\pipe\\discord-ipc-${i}`)
    : ['', '/app/com.discordapp.Discord', '/snap.discord'].flatMap(d => ten(i => `${base}${d}/discord-ipc-${i}`)); // normal, Flatpak, Snap

  function connect(i = +process.env.CLAWD_PIPE || 0) {
    if (i >= PIPES.length) return setTimeout(connect, 1000);
    const s = net.connect(PIPES[i]);
    let buf = Buffer.alloc(0), opened = false, silent;
    // A Discord that takes the connection but never answers (starting, updating, switching accounts) would leave the
    // status blank forever: drop it, and the close handler reconnects.
    s.expect = () => { clearTimeout(silent); silent = setTimeout(() => s.destroy(), REPLY_WAIT); };
    s.on('connect', () => { opened = true; s.write(frame(0, { v: 1, client_id: cfg.clientId })); s.expect(); });
    s.on('data', d => { buf = Buffer.concat([buf, d]); clearTimeout(silent); lastReply = Date.now();
      while (buf.length >= 8 && buf.length >= 8 + buf.readInt32LE(4)) {
        const len = buf.readInt32LE(4); if (len < 0) { s.destroy(); return; } let m = {};
        try { m = JSON.parse(buf.subarray(8, 8 + len)); } catch {} buf = buf.subarray(8 + len);
        error = m.evt === 'ERROR' ? m.data?.message || 'unknown error' : '';
        if (m.evt === 'READY') { sock = s; ready = true; push(true); }
      } });
    s.on('error', () => { if (!opened) connect(i + 1); });
    s.on('close', () => { clearTimeout(silent); if (sock === s) { sock = null; ready = false; } if (opened) setTimeout(connect, 1000); });
  }

  function push(force) {
    if (!ready) return;
    const wait = MIN_GAP - (Date.now() - lastSent);
    if (wait > 0 && !force) { clearTimeout(timer); timer = setTimeout(() => push(true), wait); return; }
    lastSent = Date.now(); sent = cur.text || LABEL[cur.state] || 'Idle';
    sock.write(frame(1, { cmd: 'SET_ACTIVITY', nonce: String(lastSent), args: { pid: process.pid, activity: {
      details: sent, timestamps: cur.end ? { end: cur.end } : { start }, // end: Discord counts down to it
      status_display_type: cur.state === 'idle' ? 0 : 2, // member list: what Claude is doing, or the name "Clawd" while idle
      assets: { large_image: `${cfg.baseUrl}/${img}.gif`, large_text: 'Clawd · Claude Code' } } } }));
    sock.expect();
  }

  let lastT = 0;
  const track = makeTracker();
  function handle(m) {
    if (!m || typeof m.state !== 'string') return;
    lastEvent = Date.now();
    if (m.t) { if (m.t < lastT) return track({ ...m, stale: true }); } // a slower hook from an earlier event
    m.state = track(m); if (!m.state) return;
    if (m.t) lastT = m.t; // only events that count: an ignored helper agent must not make the reply's own Stop look late
    const settles = m.state === 'quit' || SETTLES.includes(m.state);
    // This session is done, but another is still running a tool (a long build): keep showing that instead.
    const busy = settles && track.busyElsewhere(m.sid ?? '');
    if (busy) { clearTimeout(idleTimer); return set(busy); }
    clearTimeout(idleTimer);
    if (m.state === 'quit' || m.state === 'idle') return goIdle(); // quit: other sessions may still be open
    set(m.state);
    if (settles) idleTimer = setTimeout(goIdle, IDLE_AFTER);
  }

  let retried = false;
  const server = http.createServer((req, res) => {
    if (!['GET', 'POST'].includes(req.method) || req.headers.origin || req.headers['x-clawd'] !== '1') { res.writeHead(403); return res.end(); }
    if (req.method === 'GET') return res.end(JSON.stringify({ pid: process.pid, connected: ready, lastReply, lastSent, lastEvent, sent, error }));
    let b = ''; req.on('data', d => { b += d; if (b.length > 4096) req.destroy(); }).on('end', () => {
      let m; try { m = JSON.parse(b); } catch {}
      if (m?.built > BUILT && m.state !== 'quit') { res.writeHead(409); return res.end(() => process.exit(0)); } // its hook starts the new copy
      res.writeHead(204); res.end(); handle(m);
    });
  }).on('error', () => { // port taken = another daemon won the race: pass our first event to it, then quit
    if (!process.argv[3]) process.exit(0);
    post(process.argv[3], ok => { if (ok || retried) process.exit(0);
      retried = true; setTimeout(() => server.listen(PORT, '127.0.0.1'), 100); }); // refused: it was an older copy and quits, so take its place
  }).listen(PORT, '127.0.0.1', () => { // we're the only daemon: now it's safe to talk to Discord
    try { handle(JSON.parse(process.argv[3] || 'null')); } catch {}
    connect(); if (process.platform === 'win32') loop();
  });

  // New state -> random loop variant of it, unless the same state is already showing.
  function set(state) {
    if (!MANIFEST[state] || isHidden(state)) return; // unknown or hidden art: ignore entirely
    const prev = cur.state; cur = { state };
    if (state !== prev || !img.startsWith(state + '-')) img = variant(state);
    push();
  }
  let fireworks = false; // on January 1 they alternate with the normal pictures
  function goIdle() {
    if (track.busyElsewhere(null)) return;
    const s = pick(IDLE_POOL), ny = newYear(new Date()), show = ny && (ny.end || (fireworks = !fireworks)) ? ny : {};
    cur = { state: 'idle', text: show.text || IDLE[s], end: show.end }; img = show.img || variant(s); push();
    idleTimer = setTimeout(goIdle, show.end ? Math.min(IDLE_SHUFFLE, show.end - Date.now() + 50) : IDLE_SHUFFLE); // midnight on time
  }

  function shutdown() { if (ready) sock.write(frame(1, { cmd: 'SET_ACTIVITY', nonce: 'x', args: { pid: process.pid } })); setTimeout(() => process.exit(0), 300); }
}
