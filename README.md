# Dayjar

Dayjar is a memory jar for one short reflection a day. In the evening your AI app saves a summary of your day and one question. You answer it, and your answer falls into a glass jar as a folded slip of paper. At the end of the year you open the jar and read everything again.

It runs on your own computer, in English and German. It has no account and no dependencies.

## Quick start

You need [Node.js](https://nodejs.org) 22.15 or newer. In the folder of this repository, run:

```sh
npm start
```

Open <http://127.0.0.1:4180>. The jar starts with 14 fictional sample memories. **Clear 14 samples** removes them, and **Undo** brings them back.

## Views

- **Today** shows the summary and the question of the day, and the field for your answer. Without a summary you write freely or add one by hand.
- **Jar** lists the memories of a year. You can search them and filter them by month and tone.
- **Year** starts as a sealed jar. Once opened, it shows how often you wrote, your tones and themes, and each question with your answer. You can download the year as a Markdown booklet or as JSON.

`EN` and `DE` in the header switch the language.

## Connect your AI app

Dayjar includes an [MCP](https://modelcontextprotocol.io) server, so an AI app can save the summary and the question. Open **Connect** in Dayjar to copy the setup with your own paths filled in, or replace `/path/to/dayjar` below.

**Claude Code**

```sh
claude mcp add --scope user dayjar -- node /path/to/dayjar/src/cli.mjs mcp
```

**Claude Desktop** in `~/Library/Application Support/Claude/claude_desktop_config.json`, **Cursor** in `~/.cursor/mcp.json`

```json
{
  "mcpServers": {
    "dayjar": {
      "command": "node",
      "args": ["/path/to/dayjar/src/cli.mjs", "mcp"]
    }
  }
}
```

**Codex** in `~/.codex/config.toml`

```toml
[mcp_servers.dayjar]
command = "node"
args = ["/path/to/dayjar/src/cli.mjs", "mcp"]
```

The server offers six tools: `dayjar_get_today`, `dayjar_save_daily_summary`, `dayjar_add_memory`, `dayjar_list_memories`, `dayjar_draw_memory` and `dayjar_year_review`.

### Evening prompt

Send this in the evening, or schedule it if your AI app can run tasks on its own.

> Look at what we worked on today. Save a summary of my day to Dayjar in two or three sentences, addressed to me, with one open question I can answer in a minute. Leave out private details about other people. Do not add a memory. I will answer in Dayjar myself.

In German:

> Sieh dir an, woran wir heute gearbeitet haben. Speichere in Dayjar eine Zusammenfassung meines Tages in zwei oder drei Sätzen, in der Du-Form und auf Deutsch (lang: de), dazu eine offene Frage, die ich in einer Minute beantworten kann. Lass private Details über andere Menschen weg. Lege keine Erinnerung an. Ich antworte selbst in Dayjar.

For a reminder in your calendar, open **Connect**, then **Calendar**, choose a time and download the event.

## iPhone

By default only your computer can open Dayjar. There are two ways to reach it from your iPhone.

- **Tailscale.** Run `tailscale serve --bg 4180` and start Dayjar with `DAYJAR_PUBLIC_URL=https://your-mac.your-tailnet.ts.net npm start`. The connection is encrypted and limited to your own devices.
- **Home network.** Start Dayjar with `HOST=0.0.0.0 npm start` and open `http://your-mac.local:4180`.

Dayjar has no login. Everyone who can reach the address can read and change your jar.

**App.** Open the address in Safari, choose Share, then Add to Home Screen.

**Widget.** Install [Scriptable](https://scriptable.app). In Dayjar open **Connect**, then **iPhone**, and copy the widget script into a new Scriptable script. Your address and language are already filled in. Then add a small or medium Scriptable widget to your Home Screen and choose the script. It shows how many memories your jar holds, the last seven days and the question of the day.

## Mac menu bar

The menu bar shows `◯ 14` while today is open and `● 14` once you have written something. The menu holds the question, the last seven days and a link to Dayjar.

1. Install [SwiftBar](https://swiftbar.app) or [xbar](https://xbarapp.com).
2. Copy [`dayjar.5m.sh`](widgets/macos-menubar/dayjar.5m.sh) into its plugin folder.
3. For another address or for German, change `DAYJAR_URL` and `DAYJAR_LANG` at the top of the file.

## Deutsch

Dayjar gibt es vollständig auf Deutsch. Tippe oben auf `DE`. Das gilt für die App, die Beispiele, das Jahresheft und den Kalendereintrag. Für das iPhone-Widget setzt du `LANG = 'de'`, für die Menüleiste `DAYJAR_LANG`. Wenn du beides über **Verbinden** einrichtest, ist die Sprache schon gesetzt. KI-Apps speichern Texte auf Deutsch, wenn du sie darum bittest. Der deutsche Abend-Prompt oben tut das.

## Your data

All memories are in one SQLite file, `~/.dayjar/dayjar.db`. Dayjar sends nothing to the internet. An AI app that you connect can read your memories through the MCP server and processes them under its own terms.

For a backup, stop Dayjar and copy the `~/.dayjar` folder.

## Settings

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `4180` | Port of the web app |
| `HOST` | `127.0.0.1` | Network address the web app listens on |
| `DAYJAR_DATA_DIR` | `~/.dayjar` | Folder of the jar |
| `DAYJAR_PUBLIC_URL` | address of the request | Address in the widget and the calendar event |

If you change `DAYJAR_DATA_DIR`, add `"--data-dir", "/your/folder"` to the MCP arguments, or copy the setup from **Connect** again.

## How it is built

```
src/domain.mjs        Rules for days, streaks, input checks and the year review
src/store.mjs         SQLite storage
src/http-server.mjs   Web app and HTTP API
src/mcp-server.mjs    MCP server on stdin and stdout
web/                  The app in HTML, CSS and JavaScript modules, without a build step
widgets/              iPhone widget and Mac menu bar plugin
```

The web app and the MCP server open the same database, so a summary that your AI app saves appears in the open page within a minute. The service worker keeps the app's own files for offline starts and never stores memories.

`npm test` runs the tests. `node scripts/build-icons.mjs` redraws the app icons. [DESIGN.md](DESIGN.md) holds the visual rules and the HTTP API.

### Optional browser check

With Node.js 24.4 or newer and `playwright-core` installed, run `node scripts/check-reflections.mjs` to test saving and year changes in Chromium. Set `CHROMIUM_PATH` to use a local Chromium executable. If you installed Playwright outside the project, set `NODE_PATH` to its parent `node_modules` folder.

## License

[MIT](LICENSE)
