[Dayjar](../README.md) / AI and MCP

# Get one question from your day

Start with a conversation you want to remember. Your assistant can turn the part you share into a short summary and one question. It sends those to Dayjar through the [Model Context Protocol](https://modelcontextprotocol.io/). You answer in your own words.

![A question from the day’s conversation and an answer ready to fold](images/today.png)

Dayjar does not collect conversations or run a model. Your client decides which messages it can see and how it processes them. The connection gives that client tools to **read and write your jar**. Review its permissions before connecting it.

## Connect on the Mac

1. Start Dayjar and open [the local address](http://127.0.0.1:4180) on the same computer as the AI client.
2. Choose **Connect → AI (MCP)** and select your client. The local page fills in the absolute paths for your checkout and database. A remote page shows a placeholder instead.
3. Copy the command into Terminal or merge the configuration into the file named in the panel. Keep your other servers. Restart or reconnect the client.

![The AI connection panel with client tabs, a copyable command and the evening prompt](images/connect-mcp.png)

<details>
<summary>Manual setup for Claude Code, Codex, Claude Desktop and Cursor</summary>

For the default data folder, run the command for your client from the repository root.

**[Claude Code](https://code.claude.com/docs/en/mcp)**

```sh
claude mcp add --transport stdio --scope user dayjar -- node "$PWD/src/cli.mjs" mcp
```

**[Codex](https://developers.openai.com/codex/mcp/)**

```sh
codex mcp add dayjar -- node "$PWD/src/cli.mjs" mcp
```

**Claude Desktop** uses `~/Library/Application Support/Claude/claude_desktop_config.json` on macOS. **Cursor** can use `~/.cursor/mcp.json`. Merge the following entry and replace the example path.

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

If the client cannot find Node, use the absolute path returned by `command -v node`. For a custom data folder, append `"--data-dir", "/absolute/path/to/your/folder"` to the arguments. Both processes must open the same folder.

</details>

## Check the connection

Ask in your AI client

> Call `dayjar_get_today` and tell me only the date and how many memories are in my jar. Make no changes.

Compare the count with **Today**. If it differs, check the data directory. When ready, clear the fictional samples in Dayjar and try the evening prompt.

## English

> Use only today’s messages in this chat. Save two sentences about my day and one question I can answer in a minute with `dayjar_save_daily_summary`. Leave out private details about others. I’ll write the memory myself.

## Deutsch

> Nutze nur die heutigen Nachrichten in diesem Chat. Speichere mit `dayjar_save_daily_summary` auf Deutsch (`lang: de`) zwei Sätze über meinen Tag und eine Frage, die ich in einer Minute beantworten kann. Lass Privates über andere weg. Die Erinnerung schreibe ich selbst.

## Answer in Dayjar

Open **Today** on the Mac or iPhone. Use **Fold into jar** to save your answer. A new summary for the same date replaces the previous summary and question. It leaves saved memories intact. An open draft keeps its original question.

If you prefer a daily nudge, choose **Connect → Calendar**, set a time and import the downloaded event. This schedules a reminder. To automate the summary, your AI client would need scheduled tasks with access to the selected chat and the local MCP server.

## Tools

| Tool | Purpose |
| --- | --- |
| `dayjar_get_today` | Read the day, entries and recent rhythm |
| `dayjar_save_daily_summary` | Save or replace the day’s summary and question |
| `dayjar_add_memory` | Write a slip directly |
| `dayjar_list_memories` | Search and filter saved slips |
| `dayjar_draw_memory` | Draw a random slip |
| `dayjar_year_review` | Read the year in review |

The [stdio server](../src/mcp-server.mjs) and the web app share a local SQLite database. The client starts the server when it connects. No separate MCP network port is needed.
