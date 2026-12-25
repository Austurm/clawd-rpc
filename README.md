# Clawd on your Discord status

Shows what Claude Code is doing on your Discord profile, with one of 129 pixel animations of Clawd.

<img src="assets/banner.gif" width="504" alt="A Discord status card cycling through Starting a session, Thinking, Reading files, Writing code, Running tests, Tests passing, Committing, Pushing, Finished a task and Idle, taking a walk">

[Set it up](#set-it-up) or [try it in your browser](https://austurm.github.io/clawd-rpc/) first, with every animation and when it shows.

## How it works

Claude Code runs a small hook on each action. The hook tells a background Node program what happened, and that program sets your Discord status: an animation from [`v3/`](v3/) plus a line like "Running tests". After a minute without activity it shuffles idle animations, each with its own caption, and it clears when you close Claude Code. No dependencies, nothing to keep running yourself.

## Set it up

### What you need
- The Discord desktop app (the browser version can't show this status).
- Node.js from [nodejs.org](https://nodejs.org), LTS version.
- Claude Code installed and working.

### 1. Install it
Open a terminal and run:

```
claude plugin install clawd-rpc --marketplace Austurm/clawd-rpc
```

If your Claude Code is older than version 2.1.292, run these two instead:

```
claude plugin marketplace add Austurm/clawd-rpc
```
```
claude plugin install clawd-rpc@clawd-rpc
```

No `claude` command in your terminal, or want your own app name? Use the [manual install](#manual-install) instead. Use one or the other, not both.

### 2. Turn on activity sharing in Discord
Go to **Settings → Activity Privacy** and turn on **Share my activity**. Some versions of Discord call it **Share your detected activities**.

### 3. Use Claude Code
Start a Claude Code session. Clawd appears on your status within a few seconds. It changes with what Claude is doing:
- Reading, writing or searching code
- Running commands, tests, git or installs
- Subagents, tool failures, permission prompts
- Thinking and finishing, then random idle animations after about a minute
- On December 31, a countdown to midnight while idle, then fireworks

When you close Claude Code, the status clears within a few seconds.

## Who can see it

Your friends, and people in the servers where you share your activity. While Claude works, what it's doing also shows under your name in member lists, so they can read "Running tests" without opening your profile. You choose who sees it in Discord, under **Settings → Activity Privacy**.

Clawd sends Discord the animation, its short text, a time for the timer and its own process number. Your prompts, code, commands and file names stay on your computer: Clawd reads them there, only to pick the animation.

## Updating

```
claude plugin update clawd-rpc@clawd-rpc
```

Then start a new Claude Code session. With the manual install, replace the files in your `app` folder with the new ones instead, and keep your own `config.json` if you changed it. The new version takes over with Claude's next action, and the timer starts again at 0.

If you installed Clawd before December 23, 2026, that old version can't hand over yet. Close Claude Code completely once, then open it again: on Windows, also quit the Claude app in the tray; on Mac and Linux, wait 10 minutes without using Claude.

## Manual install

1. On this page, click **Code → Download ZIP** and unzip it.
2. Move the `app` folder somewhere permanent, for example `Documents\clawd-rpc`. Claude Code runs it from there, so don't delete or move it later.

`app/config.json` already points at a shared Discord application called Clawd, so your status reads "Playing Clawd". To show your own name instead, create an application at [discord.com/developers/applications](https://discord.com/developers/applications) and put its **Application ID** in `clientId`.

Open a terminal in the `app` folder and run:

```powershell
node setup.js
```

This adds Clawd's hooks to your Claude Code settings (`~/.claude/settings.json`) and saves the previous version as `settings.json.bak`. Running it again is safe and won't add duplicates.

Then continue with [turning on activity sharing](#2-turn-on-activity-sharing-in-discord).

## Troubleshooting

- **Not sure what's wrong:** run `node clawd-rpc.js status` in the folder with `clawd-rpc.js` (for the plugin, `claude plugin list --json` shows the folder). It says whether Clawd is running, whether Discord is connected and what it last sent.
- **Nothing shows:** make sure the Discord desktop app is open and activity sharing is on. If another program uses port 47123, Clawd can't start: set the environment variable `CLAWD_PORT` to another number, such as `47124`, and restart Claude Code.
- **Blank picture:** Discord loads each GIF the first time it's needed, so a state can look blank briefly. It should fill in after a moment.
- **Status stays after closing Claude:** Discord can take a few seconds to clear. On Windows, the Claude desktop app sitting in the tray counts as open. On Mac and Linux, or if Claude Code was installed through npm, the status clears after 10 minutes without Claude activity, because the closed-Claude check only finds the Windows app.
- **Want to undo:** run `claude plugin uninstall clawd-rpc@clawd-rpc`. If you used the manual install, remove the Clawd entries from `~/.claude/settings.json`, or restore `settings.json.bak`.

## Files

- [`app/`](app/): the program, hooks installer and tests.
- [`v3/`](v3/): the animations, named `<state>-<n>.gif`, 512×512 with a transparent background. [`v3/still/`](v3/still/) has the first frame of each as a PNG, for visitors who turn off motion.
- [`index.html`](index.html): the animation page, built by `node app/make-page.js`. Its fonts are in [`fonts/`](fonts/), under the SIL Open Font License.

## License

The code (`app/` and `index.html`) is under the [MIT License](LICENSE). The animations in `v3/` and `assets/` are not: they come from MyClawd and follow its terms below. The fonts are under the SIL Open Font License ([Atkinson Hyperlegible](fonts/OFL-atkinson.txt), [Silkscreen](fonts/OFL-silkscreen.txt)).

## Credits

The animations come from [MyClawd](https://codechrisb.github.io/MyClawd/) by codechrisb, which describes them as free to use for fun and non-commercial projects. They were cropped, resized and re-encoded for Discord.

Clawd, Claude and Claude Code are Anthropic's names and marks. This is a non-commercial fan project, not affiliated with, endorsed or sponsored by Anthropic. If Anthropic or codechrisb wants anything changed or removed, [open an issue](https://github.com/Austurm/clawd-rpc/issues).
