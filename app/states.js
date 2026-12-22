// Maps a Claude Code hook event to a Clawd animation. Every GIF is in exactly one group:
//   USED   - has a simple trigger below (and a label shown on Discord)
//   IDLE   - plays in the idle shuffle after Claude finishes
//   HIDDEN - doesn't fit anything, never shown
const path = require('path');

const LABEL = {
  // session
  'session-start': 'Starting a session', resume: 'Resuming a session', clear: 'Fresh context', done: 'Finished a task',
  thinking: 'Thinking…', 'night-owl': 'Coding late at night', interrupt: 'Interrupted',
  compacting: 'Compacting context', 'auto-compact': 'Auto-compacting context', 'model-switch': 'Switching models',
  'fast-mode': 'Fast mode', rewind: 'Rewinding', login: 'Logging in',
  // shell commands
  bash: 'Running commands', 'background-task': 'Running a background task', git: 'Using git',
  'git-commit': 'Committing', 'git-push': 'Pushing', 'git-pr': 'Opening a pull request', 'merge-conflict': 'Resolving merge conflicts',
  'ci-pipeline': 'Checking CI', testing: 'Running tests', 'tests-pass': 'Tests passing', lint: 'Linting', build: 'Building',
  deploy: 'Deploying', container: 'Wrangling containers', database: 'Querying a database', download: 'Downloading',
  'api-request': 'Calling an API', benchmark: 'Benchmarking', security: 'Security check', 'code-review': 'Reviewing code',
  // files and tools
  reading: 'Reading files', 'docs-read': 'Reading docs', pdf: 'Reading a PDF', excel: 'Reading a spreadsheet',
  powerpoint: 'Reading slides', video: 'Looking at a video', 'paste-image': 'Looking at an image', writing: 'Writing code',
  'memory-write': 'Updating memory', search: 'Searching the web', 'web-fetch': 'Fetching the web', browser: 'Browsing',
  screenshot: 'Taking a screenshot', tools: 'Using tools', skills: 'Using a skill', 'todo-list': 'Planning tasks',
  'mode-plan': 'Planning', 'scheduled-task': 'Scheduling a task', 'agent-spawn': 'Spawning a subagent',
  'agent-report': 'Subagent reporting back', agent: 'Subagent working', agents: 'Running subagents', 'agent-merge': 'Merging subagent results', ask: 'Asking you a question', permission: 'Waiting for permission',
  // problems
  'tool-failure': 'Tool failed', 'stop-failure': 'Hit an error', overloaded: 'API overloaded',
  'limit-5h': 'Hit the usage limit', 'limit-api-cost': 'Hit the spending limit', cwd: 'Changing folders',
};

const IDLE = [
  'idle', 'idle-book', 'idle-chat', 'idle-coffee', 'idle-doze', 'idle-fall', 'idle-heart', 'idle-juggle', 'idle-look',
  'idle-swag', 'idle-walk', 'idle-yawn',
  'radio', 'dj', 'disco',                                                             // music
  'sunny', 'partly-cloudy', 'cloudy', 'rain', 'snow', 'thunder', 'hurricane',          // weather
  'celebrate', 'teammate-idle',
];

const HIDDEN = [
  'effort-low', 'effort-medium', 'effort-high', 'effort-xhigh', 'effort-max', 'effort-adaptive', 'effort-ultrathink',
  'mode-default', 'mode-edit', 'mode-auto', 'mode-sandbox',
  'context-empty', 'context-quarter', 'context-half', 'context-three-quarters', 'context-full',
  'multitasking', 'handoff', 'ide-connected',
  'right', 'sorry', 'great-question', 'lets-look', 'proceed', 'thinking-aloud',
  'crash', 'offline', 'limit-7d', 'new-mail', 'update-available',
  'hello', 'session-end', 'prompt', 'voice-input', 'debug', 'learned', 'tutorial', 'legal', 'trading',
  'overworked', 'friday-deploy',
];
const isHidden = s => HIDDEN.includes(s);

// ---- shell commands: only the program name and its first word count, per segment ----
const RUNNER = /^(npx( --yes)?|bunx|pnpm (exec|dlx)|yarn dlx|uv run|poetry run|pipenv run|bundle exec|python3? -m|py -m)\s+/;
const PM = '(npm|pnpm|yarn|bun)';
const BASH_RULES = [
  [/^(gh|gcloud) auth login\b|^(npm|pnpm|yarn|az|docker|vercel|netlify|firebase|heroku|fly|railway) login\b/, 'login'],
  [new RegExp(`^(hyperfine|k6|wrk)\\b|^cargo bench\\b|^${PM} (run )?bench\\b`), 'benchmark'],
  [new RegExp(`^${PM} audit\\b|^(pip-audit|gitleaks|trufflehog|snyk|semgrep|bandit|trivy)\\b|^cargo audit\\b`), 'security'],
  [/^git (diff|show)\b|^gh pr (diff|view)\b/, 'code-review'],
  [/^git commit\b/, 'git-commit'], [/^git push\b/, 'git-push'], [/^gh pr\b/, 'git-pr'], [/^gh (run|workflow)\b/, 'ci-pipeline'],
  [/^git\b/, 'git'],
  [new RegExp(`^(pytest|jest|vitest|mocha|phpunit|rspec|tox)\\b|^(go|cargo|dotnet|deno|bun) test\\b|^${PM} (run )?test(:\\S+)?\\b|^playwright test\\b|^make (test|check)\\b`), 'testing'],
  [new RegExp(`^(eslint|prettier|ruff|flake8|pylint|biome|black|isort|mypy|pyright|gofmt|rustfmt|stylelint|rubocop)\\b|^cargo (clippy|fmt)\\b|^${PM} (run )?(lint|format)(:\\S+)?\\b`), 'lint'],
  [new RegExp(`^(vercel|netlify|wrangler)\\b|^(fly|firebase|serverless) deploy\\b|^railway up\\b|^terraform apply\\b|^kubectl apply\\b|^${PM} (run )?deploy\\b`), 'deploy'],
  [/^(docker|podman|kubectl|docker-compose|helm)\b/, 'container'],
  [new RegExp(`^(tsc|webpack|make|gradle|gradlew|mvn|msbuild|cmake|ninja|bazel|build)\\b|^(cargo|dotnet|go|vite|next|bun) build\\b|^${PM} (run )?build(:\\S+)?\\b`), 'build'],
  [/^(psql|mysql|sqlite3?|mongosh|redis-cli|prisma)\b/, 'database'],
  [new RegExp(`^${PM} (i|install|add|ci)\\b|^(pip3?|uv|cargo|winget|brew|apt|apt-get|choco|composer|bundle) (install|add|require)\\b|^go get\\b|^dotnet restore\\b|^(wget|git clone)\\b`), 'download'],
  [/^(curl|invoke-restmethod|invoke-webrequest|irm|iwr)\b/, 'api-request'],
];
function bashState(cmd, bg) {
  // Drop heredoc bodies and blank out quoted text first, so `echo "a; git push"` doesn't count as a push.
  for (const raw of cmd.replace(/((?<!<)<<-?\s*(['"]?)(\w+)\2[^\n]*)\n[\s\S]*?(\n\s*\3(?=\s|$)|$)/g, '$1').replace(/"[^"]*"|'[^']*'/g, '""').split(/&&|\|\||[;|\n]/)) {
    const seg = raw.trim().replace(/^(\w+=\S*\s+)+/, '').replace(/^(sudo|time|env|exec)\s+/, '')
      .replace(/^\.\/|^\S*[\\/](?=\S+\s|\S+$)/, '').toLowerCase().replace(/^(\S+)\.(exe|cmd|bat)\b/, '$1').replace(RUNNER, '')
      .replace(/^git(\s+(-c\s+\S+|--\S+))+/, 'git'); // git -C dir -c key=value commit
    for (const [re, state] of BASH_RULES) if (re.test(seg)) return state;
  }
  return bg ? 'background-task' : 'bash';
}

// "0 failed" is a pass; "2 failed", "FAIL src/x" or "FAILED" are not.
function testsFailed(r) {
  const out = typeof r === 'string' ? r : [r?.stdout, r?.stderr, r?.output].filter(Boolean).join('\n') || JSON.stringify(r || '');
  return /\b[1-9]\d*\s+(failed|failing|failures?|errors?)\b/i.test(out) || /\bFAIL(ED)?\b/.test(out) || r?.interrupted === true;
}

function fileState(p, writing) {
  const f = (p || '').toLowerCase();
  if (writing) return /claude\.md$|[\\/]memory[\\/]/.test(f) ? 'memory-write' : 'writing';
  if (f.endsWith('.pdf')) return 'pdf';
  if (/\.(xlsx?|csv|tsv)$/.test(f)) return 'excel';
  if (/\.(pptx?|key)$/.test(f)) return 'powerpoint';
  if (/\.(mp4|mov|webm|mkv|avi)$/.test(f)) return 'video';
  if (/\.(png|jpe?g|gif|webp|bmp)$/.test(f)) return 'paste-image';
  if (/\.(md|mdx|rst|txt)$/.test(f) || /readme/.test(path.basename(f))) return 'docs-read';
  return 'reading';
}

const TOOLS = {
  Read: 'file', NotebookRead: 'file', Write: 'write', Edit: 'write', MultiEdit: 'write', NotebookEdit: 'write',
  Grep: 'reading', Glob: 'reading', LS: 'reading', WebSearch: 'search', WebFetch: 'web-fetch',
  Task: 'agent-spawn', Agent: 'agent-spawn', TodoWrite: 'todo-list', Skill: 'skills', AskUserQuestion: 'ask',
  EnterPlanMode: 'mode-plan', ExitPlanMode: 'mode-plan', CronCreate: 'scheduled-task', ScheduleWakeup: 'scheduled-task',
};
function toolState(name = '', input = {}) {
  if (name === 'Bash' || name === 'PowerShell') return bashState(input.command || '', input.run_in_background);
  const t = TOOLS[name];
  if (t === 'file') return fileState(input.file_path);
  if (t === 'write') return fileState(input.file_path || input.notebook_path, true);
  if (t) return t;
  if (/screenshot/i.test(name) || /screenshot/.test(input.action || '')) return 'screenshot';
  if (/browser|chrome|playwright|puppeteer/i.test(name)) return 'browser';
  return 'tools';
}

const SLASH = { compact: 'compacting', clear: 'clear', resume: 'resume', model: 'model-switch', fast: 'fast-mode',
  rewind: 'rewind', review: 'code-review', 'security-review': 'security', login: 'login' };
function promptState(p = '') {
  const cmd = (p.trim().match(/^\/([\w:-]+)/) || [])[1];
  if (SLASH[cmd]) return SLASH[cmd];
  return new Date().getHours() < 5 ? 'night-owl' : 'thinking';
}

function stateFor(e) {
  switch (e.hook_event_name) {
    case 'SessionStart': return { resume: 'resume', clear: 'clear', compact: 'compacting' }[e.source] || 'session-start';
    case 'UserPromptSubmit': return promptState(e.prompt);
    case 'PreToolUse': return toolState(e.tool_name, e.tool_input);
    case 'PostToolUse': {
      if (e.tool_name !== 'Bash' && e.tool_name !== 'PowerShell') return 'thinking';
      const cmd = e.tool_input?.command || '';
      if (bashState(cmd) === 'testing' && !e.tool_input.run_in_background && !testsFailed(e.tool_response)) return 'tests-pass';
      if (/(^|&&|;)\s*git\b/.test(cmd) && /\bCONFLICT\b/.test(JSON.stringify(e.tool_response || ''))) return 'merge-conflict';
      return 'thinking';
    }
    case 'PostToolUseFailure': return 'tool-failure';
    case 'SubagentStop': return 'agent-report';
    case 'Notification': return /permission/i.test(`${e.notification_type} ${e.message}`) ? 'permission'
      : /idle|waiting for your input/i.test(`${e.notification_type} ${e.message}`) ? 'idle' : undefined;
    case 'PreCompact': return e.trigger === 'auto' ? 'auto-compact' : 'compacting';
    case 'Interrupt': return e.reason === 'rewind' ? 'rewind' : 'interrupt';
    case 'Stop': return 'done';
    case 'StopFailure': return { server_error: 'overloaded', rate_limit: 'limit-5h', billing_error: 'limit-api-cost' }[e.error] || 'stop-failure';
    case 'CwdChanged': return 'cwd';
    case 'PostModelSwitch': return 'model-switch';
    case 'SessionEnd': return 'quit';
  }
}

// Per session (session_id): its subagents and how many of its tools are still running.
// Subagents: one busy shows 'agent', two or more 'agents', and when the last of several stops, 'agent-merge'.
function makeTracker() {
  const sessions = new Map();
  const get = sid => sessions.get(sid) || sessions.set(sid, { agents: new Set(), peak: 0, running: 0, last: null, reset: 0 }).get(sid);
  const track = m => {
    const sid = m.sid ?? '', s = get(sid);
    // Any way a reply or session ends resets that session, so nothing gets stuck (an error or Esc sends no Stop).
    if (['Stop', 'StopFailure', 'Interrupt', 'SessionStart', 'SessionEnd'].includes(m.ev)) {
      // A closed session stays as an empty entry, so a late event from it can't bring it back as busy.
      Object.assign(s, { agents: new Set(), peak: 0, running: 0, last: null, reset: m.t || 0 });
      return m.state;
    }
    if (m.t < s.reset) return; // hooks run in the background: this happened before the reply ended
    if (m.ev === 'PreToolUse') s.running++;
    if (m.ev === 'PostToolUse' || m.ev === 'PostToolUseFailure') s.running = Math.max(0, s.running - 1);
    if (m.stale) return; // a late event still counts its tool, but must not change subagents or the status
    let state = m.state;
    if (m.ev === 'SubagentStop') {
      // Claude Code's own helper agents (prompt suggestions, titles) also send SubagentStop after a reply.
      // Only a subagent seen working counts, so they don't replace "Finished a task".
      if (!s.agents.has(m.aid)) return;
      s.agents.delete(m.aid);
      if (!s.agents.size && s.peak >= 2) { s.peak = 0; state = 'agent-merge'; }
    } else if (m.aid) { s.agents.add(m.aid); s.peak = Math.max(s.peak, s.agents.size); state = s.agents.size >= 2 ? 'agents' : 'agent'; }
    if (s.running > 0) s.last = state;
    return state;
  };
  // What another session is doing while one of its tools still runs (null: every session), so a finish elsewhere doesn't hide it.
  track.busyElsewhere = sid => { for (const [k, s] of sessions) if (k !== sid && s.running > 0) return s.last; };
  return track;
}

// States after which nothing more is coming (turn over, an error, a session just opened): the daemon goes idle after them.
const SETTLES = ['done', 'idle', 'stop-failure', 'overloaded', 'limit-5h', 'limit-api-cost', 'session-start', 'resume', 'clear'];

module.exports = { stateFor, LABEL, IDLE, HIDDEN, isHidden, makeTracker, SETTLES };
