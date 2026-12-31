[![Dayjar. A memory jar app. Keep your 2027.](docs/media/poster.jpg)](docs/media/dayjar-2027.mp4?raw=true)

<p align="center">
  <a href="docs/media/dayjar-2027.mp4?raw=true"><strong>Watch the 30-second film</strong></a> ·
  <a href="#start-on-your-mac">Start here</a> ·
  <a href="#iphone-web-app">iPhone</a> ·
  <a href="#widgets">Widgets</a> ·
  <a href="#one-question-from-your-chat">AI &amp; MCP</a> ·
  <a href="#deutsch">Deutsch</a>
</p>

# Dayjar

> Snow on the last train home. You fell asleep on my shoulder.

Write a moment you want to remember and tap **Fold into jar**. At the end of the year, pull out a slip and read it again.

Dayjar runs on your computer. Write in English or German, on your Mac or from your iPhone. If you like, a connected AI assistant can turn the day's conversation into one question.

![Dayjar on desktop with a folded-paper jar, an evening question and a response in the editor](docs/images/today.png)

## Start on your Mac

Install [Node.js](https://nodejs.org/) 22.15 or newer. From Terminal, run

```sh
git clone https://github.com/vibecodooor/dayjar.git
cd dayjar
npm start
```

Open [Dayjar on this computer](http://127.0.0.1:4180). There’s no package install or Dayjar account. Try **Draw a memory** with the 14 fictional entries, then choose **Clear 14 samples** when you want an empty jar.

- **Today** · Write freely or answer a question. Choose a tone and fold your note. You can add another moment on the same day.
- **Jar** · Find a memory by word, month or tone. Open a slip to edit it.
- **Year** · Unseal a year, draw a slip at random or download a booklet.

## iPhone web app

The journal is a **progressive web app (PWA)**. You can install it from Safari without Xcode. The iPhone and Mac use the same jar.

<p align="center">
  <img src="docs/images/iphone-today.png" width="31%" alt="Answering a question on the last day of 2027">
  <img src="docs/images/iphone-archive.png" width="31%" alt="Browsing the jar by date and tone">
  <img src="docs/images/iphone-sealed.png" width="31%" alt="The sealed 2027 jar ready to open">
</p>

1. Start Dayjar on your Mac. [Set up a private HTTPS address](docs/iphone.md#connect-your-iphone) that your iPhone can reach.
2. Open that address in Safari. Tap **Share → Add to Home Screen**.
3. Turn on **Open as Web App**, then tap **Add**. Open Dayjar from its icon.

Keep the Mac awake and Dayjar running to read and save entries. The web app can cache its interface. Unsaved drafts stay in the browser where you wrote them.

[Full iPhone setup and troubleshooting](docs/iphone.md) · [Apple’s Safari guide](https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/27/ios/27)

## Widgets

The native widgets show your jar on the **Mac desktop** or **iPhone Home Screen**. Before you write, you see today’s question. After you save a note, the next refresh brings up its title. The dots show which days you wrote this week.

<p align="center">
  <img src="widgets/apple/images/medium-question.png" width="60%" alt="Medium Dayjar widget asking who made you laugh today, with a jar and seven weekdays">
  <img src="widgets/apple/images/small-kept.png" width="28%" alt="Small Dayjar widget showing a saved memory and the new total">
</p>

These previews come from the SwiftUI views with fictional data. [Build and install the WidgetKit companion with Xcode](widgets/apple/README.md) or [see both sizes before and after writing](docs/media/README.md#widgets).

**Without Xcode** · Use the [Scriptable widget on iPhone](docs/iphone.md#scriptable-on-iphone) or [SwiftBar on Mac](docs/iphone.md#mac-menu-bar). These are separate from the Safari web app.

## One question from your chat

> **Today’s summary**
>
> You missed the last tram. You walked home together through the snow.
>
> **What made you glad you walked?**
>
> You took my hand. Halfway across the bridge, we slowed down.

Dayjar can receive a summary and one question through the [Model Context Protocol](https://modelcontextprotocol.io/). You decide which conversation to use. Your AI client writes the prompt. You write the memory.

1. On the Mac running Dayjar, open **Connect → AI (MCP)**. Choose Claude Code, Claude Desktop, Codex or Cursor.
2. Copy the command or configuration into your client, then reconnect it.
3. Send the evening prompt below in a chat that has some of your day in it.

> Use only today’s messages in this chat. Save two sentences about my day and one question I can answer in a minute with `dayjar_save_daily_summary`. Leave out private details about others. I’ll write the memory myself.

Open **Today** to answer. An idle page checks for updates once a minute. You can also use **Add today’s AI summary** to paste a summary and question yourself.

[![Connect shows the Claude Code command and the evening prompt](docs/images/connect-mcp.png)](docs/ai.md)

Dayjar has no background access to your chats. A connected client can read and write memories. Use one you trust and review its permissions. [Set up MCP, verify the connection or schedule a reminder](docs/ai.md).

## Open the year

Choose **Year → Unseal 2027** to see your notes by month, the tones you chose and your answers next to their original questions. The seal is a ritual. You can still read individual slips in **Jar** at any time.

![The open jar beside a year of memories, monthly counts and answers to two reflection questions](docs/images/year.png)

Choose **Download Markdown booklet** for a readable copy or **Download JSON** for the year’s data.

## Deutsch

Wähle oben **DE**. Unter **Heute** kannst du frei schreiben oder eine Frage beantworten. Tippe auf **Ins Glas legen**. Im **Rückblick** öffnest du das Jahr und kannst dein Jahresheft herunterladen.

Für eine Frage aus deinem Chat öffne **Verbinden → KI (MCP)** und richte deinen Assistenten ein. Kopiere anschließend den [deutschen Abend-Prompt](docs/ai.md#deutsch) in den Chat.

## Your data

Dayjar stores the jar in `~/.dayjar/dayjar.db`. By default, only the computer running Dayjar can reach it. **Anyone who can reach the web app can read and change the jar.** Keep it private. A widget may show a question or the title of a memory on your screen.

For a backup, close the web server and connected MCP processes, then copy the entire `~/.dayjar` folder. Browser drafts are separate.

<details>
<summary>Server settings</summary>

| Environment variable | Default | What it controls |
| --- | --- | --- |
| `HOST` | `127.0.0.1` | Listening address |
| `PORT` | `4180` | Web server port |
| `DAYJAR_DATA_DIR` | `~/.dayjar` | Folder containing the SQLite database |
| `DAYJAR_PUBLIC_URL` | Request origin | Base URL for widget links and calendar events |

Changing the URL alone does not provide network access. If you move the data folder, copy the new setup from **Connect** so the AI client uses the same jar.

</details>

## Development

The [web app](web/) and [MCP server](src/mcp-server.mjs) share a [SQLite store](src/store.mjs). Both run on Node.js with no runtime packages. The [Apple widgets](widgets/apple/) are a separate optional build.

```sh
npm test
```

For the optional Chromium check, use Node.js 24.4 or newer with `playwright-core` installed. Set `NODE_PATH` to the containing `node_modules` directory if it is outside this checkout.

```sh
CHROMIUM_PATH="/path/to/chromium" node scripts/check-reflections.mjs
```

[Design and API](DESIGN.md) · [Screenshots and trailer](docs/media/) · [Film source](film/) · [MIT license](LICENSE)
