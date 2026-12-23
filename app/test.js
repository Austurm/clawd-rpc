const assert = require('assert');
const { stateFor, LABEL, IDLE, HIDDEN, SETTLES, newYear } = require('./states');
const MANIFEST = require('./manifest.json');

// 1. Every GIF is in exactly one group, and every group entry is a real GIF.
const used = Object.keys(LABEL);
for (const s of Object.keys(MANIFEST)) {
  const groups = [used.includes(s) && 'used', IDLE[s] && 'idle', HIDDEN.includes(s) && 'hidden'].filter(Boolean);
  assert.strictEqual(groups.length, 1, `${s} is in ${groups.length ? groups.join(' + ') : 'no group'}`);
}
for (const s of [...used, ...Object.keys(IDLE), ...HIDDEN]) assert.ok(MANIFEST[s], `${s} has no GIF`);

// 2. Every used state has a trigger that actually produces it.
const pre = (tool_name, tool_input = {}) => ({ hook_event_name: 'PreToolUse', tool_name, tool_input });
const b = command => pre('Bash', { command });
const up = prompt => ({ hook_event_name: 'UserPromptSubmit', prompt });
const post = (command, stdout) => ({ hook_event_name: 'PostToolUse', tool_name: 'Bash', tool_input: { command }, tool_response: { stdout } });
const night = new Date().getHours() < 5;
const SAMPLES = {
  'session-start': { hook_event_name: 'SessionStart', source: 'startup' }, resume: up('/resume'), clear: up('/clear'),
  done: { hook_event_name: 'Stop' }, thinking: night ? null : up('hi'), 'night-owl': night ? up('hi') : null,
  interrupt: { hook_event_name: 'Interrupt', reason: 'stop' }, rewind: { hook_event_name: 'Interrupt', reason: 'rewind' },
  compacting: up('/compact'), 'auto-compact': { hook_event_name: 'PreCompact', trigger: 'auto' },
  'model-switch': up('/model'), 'fast-mode': up('/fast'), login: up('/login'),
  bash: b('node a.js'), 'background-task': pre('Bash', { command: 'sleep 9', run_in_background: true }), git: b('git status'),
  'git-commit': b('git commit -m x'), 'git-push': b('git push'), 'git-pr': b('gh pr create'), 'ci-pipeline': b('gh run list'),
  'merge-conflict': post('git merge main', 'CONFLICT (content): Merge conflict in a.js'),
  testing: b('npm test'), 'tests-pass': post('pytest', '5 passed, 0 failed'), lint: b('npx eslint .'), build: b('npm run build'),
  deploy: b('vercel --prod'), container: b('docker ps'), database: b('psql -c "select 1"'), download: b('npm install react'),
  'api-request': b('curl https://x'), benchmark: b('hyperfine "node a.js"'), security: b('npm audit'), 'code-review': b('git diff'),
  reading: pre('Read', { file_path: 'a.js' }), 'docs-read': pre('Read', { file_path: 'README.md' }), pdf: pre('Read', { file_path: 'a.pdf' }),
  excel: pre('Read', { file_path: 'a.csv' }), powerpoint: pre('Read', { file_path: 'a.pptx' }), video: pre('Read', { file_path: 'a.mp4' }),
  'paste-image': pre('Read', { file_path: 'a.png' }), writing: pre('Write', { file_path: 'a.js' }),
  'memory-write': pre('Edit', { file_path: 'C:/p/CLAUDE.md' }), search: pre('WebSearch'), 'web-fetch': pre('WebFetch'),
  browser: pre('mcp__Claude_Browser__navigate'), screenshot: pre('mcp__computer-use__screenshot'), tools: pre('mcp__slack__send'),
  skills: pre('Skill'), 'todo-list': pre('TodoWrite'), 'mode-plan': pre('EnterPlanMode'), 'scheduled-task': pre('CronCreate'),
  'agent-spawn': pre('Agent'), 'agent-report': { hook_event_name: 'SubagentStop' }, ask: pre('AskUserQuestion'),
  permission: { hook_event_name: 'Notification', message: 'Claude needs your permission to use Bash' },
  'tool-failure': { hook_event_name: 'PostToolUseFailure' }, 'stop-failure': { hook_event_name: 'StopFailure', error: 'unknown' },
  overloaded: { hook_event_name: 'StopFailure', error: 'server_error' },
  'limit-5h': { hook_event_name: 'StopFailure', error: 'rate_limit', last_assistant_message: 'You\'ve hit your session limit · resets 3pm' },
  'limit-7d': { hook_event_name: 'StopFailure', error: 'rate_limit', last_assistant_message: 'You\'ve hit your weekly limit · resets Mon 12:00am' }, 'limit-api-cost': { hook_event_name: 'StopFailure', error: 'billing_error' },
  cwd: { hook_event_name: 'CwdChanged' },
};
// agent, agents and agent-merge come from counting in clawd-rpc.js (tested with the fake Discord), not from stateFor
for (const s of ['agent', 'agents', 'agent-merge']) SAMPLES[s] = null;
for (const s of used) {
  if (!(s in SAMPLES)) assert.fail(`no sample trigger for used state ${s}`);
  if (SAMPLES[s]) assert.strictEqual(stateFor(SAMPLES[s]), s, `trigger for ${s}`);
}

// 3. A few edge cases.
const t = (e, s) => assert.strictEqual(stateFor(e), s, JSON.stringify(e));
t(b('ls build/'), 'reading'); t(b('cd app && npm test'), 'testing'); t(b('python -m pytest'), 'testing'); t(b('git merge main'), 'git');
t(post('pytest', '3 passed, 2 failed'), 'thinking'); t(post('git merge main', 'Fast-forward'), 'thinking');
t(pre('Grep'), 'reading'); t(pre('ExitPlanMode'), 'mode-plan'); t(up('/effort max'), night ? 'night-owl' : 'thinking');
t({ hook_event_name: 'Notification', message: 'Claude is waiting for your input' }, 'idle');
t({ hook_event_name: 'Notification', message: 'Signed in' }, undefined);
t(b('git -C app -c user.name="A B" commit -m x'), 'git-commit'); t(b('git --no-pager diff'), 'code-review');
t(b("cat > notes.txt <<'EOF'\ngit push\nEOF"), 'writing'); t(b("cat > a <<EOF\nx\nEOF\nnpm test"), 'testing'); // heredoc text isn't a command
t(post('cd app && git merge main', 'CONFLICT (content): Merge conflict in a.js'), 'merge-conflict');
t({ hook_event_name: 'PostToolUse', tool_name: 'Bash', tool_input: { command: 'npm test', run_in_background: true }, tool_response: {} }, 'thinking'); // only started
t({ hook_event_name: 'PostToolUse', tool_name: 'mcp__x__run', tool_input: { command: ['npm', 'test'] } }, 'thinking'); // not a shell command
// Chained git: the last commit, push or PR counts; plain git and diffs give way to anything else.
for (const [c, s] of [
  ['git add . && git commit -m x && git push', 'git-push'], ['cd app && git add -A && git commit -m x', 'git-commit'],
  ['git diff --stat && git add . && git commit -m x', 'git-commit'], ['git push && curl https://x', 'git-push'], ['git add .; if ($?) { git commit -m x }', 'git-commit'],
  ['git push -u origin x && gh pr create', 'git-pr'], ['git pull && npm test', 'testing'], ['npm test && git push', 'testing'],
  ['git status && git log | head', 'git'], ['git stash push', 'git'], ['git diff | cat', 'code-review'],
  ['git push && gh pr checks --watch', 'git-push'], ['gh pr checks 12', 'ci-pipeline'],
  // Git words inside a message are not commands, with escaped quotes or a PowerShell here-string either.
  ['git commit -m "Show \\"git add . && git push\\" as Pushing"', 'git-commit'], ["git commit -m @'\nDon't lose it\n\ngit push shows Pushing\n'@", 'git-commit'],
  // Shell lines that only read, or only read and write, files. Anything else stays "Running commands".
  ['cat a.js | head -40', 'reading'], ['cd app && grep -rn "x" . 2>/dev/null | sort | wc -l', 'reading'], ['Get-Content a.js | Select-Object -First 5', 'reading'],
  ['find . -name "*.js" | xargs grep x', 'reading'], ['cat a b > c', 'writing'], ['sed -i "s/a/b/" a.js && cat a.js', 'writing'], ["echo hi > a.txt", 'writing'],
  ['find . -name "*.tmp" -delete', 'bash'], ['find . | xargs rm', 'bash'], ['ls && node x.js', 'bash'], ['cat a.js | node', 'bash'], ['echo hi', 'bash'], ['cd app', 'bash'], ['', 'bash'],
  ['find . -exec rm {} +', 'bash'], ['ls & rm -rf dist', 'bash'], ['& "C:/a b/x.exe" y', 'bash'],
  ['node test.js', 'testing'], ['node app/test.js', 'testing'], ['node --test', 'testing'], ['node login.test.mjs', 'testing'], ['node latest.js', 'bash'],
  ['node --check test.js', 'bash'], ['pytest --version', 'bash'], ['mocha --check-leaks', 'testing'], // the first two run no tests
]) t(b(c), s);
t(pre('mcp__ccd_turn__update_plan'), 'todo-list'); t(pre('TaskCreate'), 'todo-list'); t(pre('TaskUpdate'), 'todo-list'); t(pre('Workflow'), 'agents');
// "Tests passing" needs the tests' own result: a pipe, ;, & or || after them hides it, whatever the output says.
for (const c of ['npm test &', 'npm test > log 2>&1 & sleep 1', 'node --check test.js', 'npm test 2>&1 | tail -5', 'npm test; echo done', 'npm test || true', 'npm test > out.txt 2>&1\ntail out.txt']) t(post(c, 'ok'), 'thinking');
for (const c of ['npm test', 'cd app; npm test 2>&1', 'npm test && echo done', 'npm test\n']) t(post(c, 'ok'), 'tests-pass');
t({ ...post('npm test'), tool_response: { stdout: '', backgroundTaskId: 'b1' } }, 'thinking'); // took long, so Claude Code moved it to the background
// New Year: a countdown to midnight on December 31, fireworks on January 1, nothing on other days.
assert.strictEqual(newYear(new Date(2026, 11, 31, 9)).end, +new Date(2027, 0, 1));
assert.ok(MANIFEST.celebrate >= 3 && newYear(new Date(2027, 0, 1, 23, 59)).img === 'celebrate-3');
for (const d of [new Date(2026, 11, 30, 23, 59), new Date(2027, 0, 2), new Date(2026, 0, 31), new Date(2026, 11, 1)]) assert.strictEqual(newYear(d), undefined);
for (const text of [...Object.values(LABEL), ...Object.values(IDLE)]) assert.ok(text.length >= 2 && text.length <= 32, text); // short enough for a member list
// 4. Nothing reachable is hidden.
const { isHidden } = require('./states');
for (const e of Object.values(SAMPLES).filter(Boolean)) assert.ok(!isHidden(stateFor(e)));

t({ hook_event_name: 'StopFailure', error: 'rate_limit' }, 'limit-5h');
t({ hook_event_name: 'PostModelSwitch' }, 'model-switch');
// 5. Subagent tracking (makeTracker): one, two, merge, single stop, reset on Stop.
const { makeTracker } = require('./states');
const tr = makeTracker(), ev = (ev, aid, state = 'reading') => tr({ ev, aid, state });
assert.strictEqual(ev('PreToolUse', undefined), 'reading');               // main agent: unchanged
assert.strictEqual(ev('PreToolUse', 'A1'), 'agent');                       // one subagent busy
assert.strictEqual(ev('PreToolUse', 'A2'), 'agents');                      // two at once
assert.strictEqual(ev('SubagentStop', 'A1', 'agent-report'), 'agent-report');
assert.strictEqual(ev('SubagentStop', 'A2', 'agent-report'), 'agent-merge'); // last of several
ev('PreToolUse', 'B1'); assert.strictEqual(ev('SubagentStop', 'B1', 'agent-report'), 'agent-report'); // single: no merge
ev('PreToolUse', 'C1'); ev('PreToolUse', 'C2'); ev('Stop', undefined, 'done');
assert.strictEqual(ev('PreToolUse', 'C3'), 'agent');                       // Stop cleared the count
for (const end of ['StopFailure', 'Interrupt', 'SessionStart', 'SessionEnd']) {  // replies can end without a Stop
  const tr2 = makeTracker(); tr2({ ev: 'PreToolUse', aid: 'X1' }); tr2({ ev: 'PreToolUse', aid: 'X2' }); tr2({ ev: end, state: 'x' });
  assert.strictEqual(tr2({ ev: 'PreToolUse', aid: 'Y1', state: 'reading' }), 'agent', end);
}
// Quoted text is not a command; settling states are real states.
{ const b = c => stateFor({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: c } });
  assert.strictEqual(b('echo "a; git push"'), 'bash');
  assert.strictEqual(b("git commit -m 'fix; npm test'"), 'git-commit');
  assert.strictEqual(b('cd app && npm test'), 'testing');
  for (const s of SETTLES) assert.ok(s === 'idle' || LABEL[s], `${s} in SETTLES has no label`);
  for (const e of Object.values(SAMPLES)) if (e?.hook_event_name === 'StopFailure') assert.ok(SETTLES.includes(stateFor(e)), `${stateFor(e)} never goes idle`); }
// Sessions are tracked apart: subagents and running tools in one don't leak into another.
{ const tr3 = makeTracker();
  tr3({ ev: 'PreToolUse', sid: 'A', aid: 'a1', state: 'reading' });
  assert.strictEqual(tr3({ ev: 'PreToolUse', sid: 'B', aid: 'b1', state: 'reading' }), 'agent', 'one subagent per session is not "agents"');
  const tr4 = makeTracker();
  tr4({ ev: 'PreToolUse', sid: 'A', state: 'build' });               // a long build in A
  tr4({ ev: 'Stop', sid: 'B', state: 'done' });                       // B finishes
  assert.strictEqual(tr4.busyElsewhere('B'), 'build', 'A is still building');
  assert.strictEqual(tr4.busyElsewhere(null), 'build');
  tr4({ ev: 'PostToolUse', sid: 'A', state: 'thinking' });
  assert.strictEqual(tr4.busyElsewhere('B'), undefined, 'A finished its tool');
  tr4({ ev: 'PreToolUse', sid: 'A', state: 'bash' }); tr4({ ev: 'Interrupt', sid: 'A', state: 'interrupt' });
  assert.strictEqual(tr4.busyElsewhere(null), undefined, 'an interrupt clears running tools'); }
// A late "tool finished" still ends that tool, without touching the status or subagents.
{ const tr5 = makeTracker();
  tr5({ ev: 'PreToolUse', sid: 'A', state: 'bash' });
  assert.strictEqual(tr5({ ev: 'PostToolUse', sid: 'A', state: 'thinking', stale: true }), undefined);
  assert.strictEqual(tr5.busyElsewhere('B'), undefined, 'A is no longer running a tool');
  tr5({ ev: 'PreToolUse', sid: 'A', aid: 'x', state: 'reading', stale: true });
  assert.strictEqual(tr5({ ev: 'PreToolUse', sid: 'A', aid: 'y', state: 'reading' }), 'agent', 'late subagent event not counted'); }
// A SubagentStop from an agent never seen working (Claude Code's helpers) changes nothing.
{ const tr6 = makeTracker();
  assert.strictEqual(tr6({ ev: 'SubagentStop', sid: 'A', aid: 'helper', state: 'agent-report' }), undefined);
  tr6({ ev: 'PreToolUse', sid: 'A', aid: 'real', state: 'reading' });
  assert.strictEqual(tr6({ ev: 'SubagentStop', sid: 'A', aid: 'real', state: 'agent-report' }), 'agent-report'); }
// A tool start that arrives after its reply ended (hooks run in the background) doesn't leave the session looking busy.
{ const tr7 = makeTracker();
  tr7({ ev: 'Stop', sid: 'A', state: 'done', t: 10 });
  tr7({ ev: 'PreToolUse', sid: 'A', state: 'bash', t: 5, stale: true });
  assert.strictEqual(tr7.busyElsewhere(null), undefined, 'a tool start from before the reply ended is ignored');
  tr7({ ev: 'SessionEnd', sid: 'A', state: 'quit', t: 20 });
  tr7({ ev: 'PreToolUse', sid: 'A', state: 'bash', t: 15, stale: true });
  assert.strictEqual(tr7.busyElsewhere(null), undefined, 'and after the session closed'); }

// 6. The daemon against a fake Discord: it drops a Discord that never answers, reconnects after Discord restarts, shows a finished
//    reply and then an idle picture with its own caption, answers the status command, and hands over to a newer copy.
function ipcTest(done) {
  const net = require('net'), http = require('http'), os = require('os'), fs = require('fs'), path = require('path'), { spawn, execFile } = require('child_process');
  const send = (ev, state, t, aid) => new Promise(ok => http.request({ host: '127.0.0.1', port: env.CLAWD_PORT, method: 'POST',
    headers: { 'x-clawd': '1' } }, r => { r.resume(); ok(); }).on('error', ok).end(JSON.stringify({ ev, state, t, aid, sid: 'A' })));
  const pids = new Set(); // every program this test started
  const running = () => new Promise(ok => http.get({ host: '127.0.0.1', port: env.CLAWD_PORT, headers: { 'x-clawd': '1' } }, r => { let b = '';
    r.on('data', d => b += d).on('end', () => { const { pid } = JSON.parse(b); pids.add(pid); ok(pid); }); }).on('error', () => setTimeout(() => ok(running()), 100)));
  // Runs the real hook of the copy in `dir`, from inside that folder. Gives the PID of the program that runs afterwards.
  const hook = dir => new Promise(ok => execFile(process.execPath, [path.join(dir, 'clawd-rpc.js'), 'hook'], { env, cwd: dir }, () => ok(running()))
    .stdin.end('{"hook_event_name":"PreToolUse","tool_name":"Bash"}'));
  // An update: the same copy's hook leaves the program alone, a newer copy's hook replaces it, and the folder of that hook isn't locked.
  async function handover() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clawd-')), quit = new Promise(ok => daemon.once('exit', ok));
    fs.cpSync(__dirname, dir, { recursive: true }); fs.appendFileSync(path.join(dir, 'states.js'), '\n'); // changed later = newer
    steps.push('same copy'); assert.strictEqual(await hook(__dirname), daemon.pid, 'a hook of the same copy restarted the program');
    steps.push('newer copy'); await hook(dir); await quit; await running();
    fs.rmSync(dir, { recursive: true });
    // A newer program that finds the port taken by an older one takes its place, so two starting at once never leave none.
    steps.push('both starting'); const newer = spawn(process.execPath, [path.join(__dirname, 'clawd-rpc.js'), 'daemon', '{"state":"bash","built":1e15}'], { env, stdio: 'ignore', windowsHide: true });
    pids.add(newer.pid); while (await running() !== newer.pid) await new Promise(ok => setTimeout(ok, 50));
  }
  const env = { ...process.env, CLAWD_PORT: String(47200 + Math.floor(Math.random() * 700)), CLAWD_PIPE: '7',
    CLAWD_QUIT_AFTER: '0', CLAWD_REPLY_WAIT: '1000', CLAWD_GAP: '0', CLAWD_IDLE_AFTER: '300' };
  if (process.platform !== 'win32') env.XDG_RUNTIME_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'clawd-'));
  const PIPE = process.platform === 'win32' ? '\\\\?\\pipe\\discord-ipc-7' : path.join(env.XDG_RUNTIME_DIR, 'discord-ipc-7');
  const j = Buffer.from('{"cmd":"DISPATCH","evt":"READY","data":{"v":1}}'), READY = Buffer.alloc(8 + j.length);
  READY.writeInt32LE(1, 0); READY.writeInt32LE(j.length, 4); j.copy(READY, 8);
  const steps = [], socks = new Set(); let conns = 0, server, daemon;
  const timeout = setTimeout(() => finish(new Error('daemon against fake Discord, steps: ' + (steps.join(', ') || 'none'))), 15000);
  function finish(err) { clearTimeout(timeout); for (const p of pids) try { process.kill(p); } catch {} server.close(); for (const s of socks) s.destroy(); done(err); }
  function listen() {
    if (process.platform !== 'win32') fs.rmSync(PIPE, { force: true });
    server = net.createServer(s => { const n = ++conns; socks.add(s); s.on('close', () => socks.delete(s)).on('error', () => {});
      s.on('data', d => {
        if (d.readInt32LE(0) === 0) { steps.push('handshake ' + n); if (n > 1) s.write(READY); return; } // the first Discord never answers
        steps.push('status ' + n);
        if (n === 2) { server.close(); for (const x of socks) x.destroy(); setTimeout(listen, 500); } // Discord restarts
        if (n !== 3) return; s.write(Buffer.from([1, 0, 0, 0, 2, 0, 0, 0, 123, 125])); // answers {} like the real one, or the daemon hangs up
        const text = d.toString();
        if (steps.at(-1) === 'status 3' && !steps.includes('events sent')) { steps.push('events sent');
          // A helper agent's stop overtakes the reply's own Stop: "Finished a task" must still show.
          send('UserPromptSubmit', 'thinking', 10).then(() => send('SubagentStop', 'agent-report', 30, 'helper')).then(() => send('Stop', 'done', 20)); }
        if (text.includes('Finished a task')) steps.push(text.includes('"status_display_type":2') ? 'done shown' : 'done without member list text');
        if (!text.includes('"status_display_type":0') || !steps.includes('done shown')) return;
        const { details, assets } = JSON.parse(text.slice(text.lastIndexOf('{"cmd"'))).args.activity, art = assets.large_image.match(/([^/]+)-\d+\.gif$/)[1];
        if (details !== (newYear(new Date())?.text ?? IDLE[art])) return finish(new Error(`idle text for ${art}: ${details}`));
        execFile(process.execPath, [path.join(__dirname, 'clawd-rpc.js'), 'status'], { env }, (e, out) => {
          if (!/running \(PID \d+\)[^]*Discord: +connected/.test(out) || !out.includes(`"${details}"`)) return finish(new Error('status command said: ' + out));
          handover().then(() => finish(), finish); });
      }); });
    server.listen(PIPE);
  }
  listen();
  daemon = spawn(process.execPath, [path.join(__dirname, 'clawd-rpc.js'), 'daemon'], { env, stdio: 'ignore', windowsHide: true }); pids.add(daemon.pid);
}
ipcTest(err => {
  if (err) { console.error(err.message); process.exit(1); }
  console.log(`all tests pass: ${used.length} used, ${Object.keys(IDLE).length} idle, ${HIDDEN.length} hidden = ${Object.keys(MANIFEST).length} GIF states`);
});
