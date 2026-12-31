#!/usr/bin/env node
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

import { ValidationError, localDateString, parseInteger } from './domain.mjs'
import { createAppServer } from './http-server.mjs'
import { runMcpServer } from './mcp-server.mjs'
import { DayjarStore } from './store.mjs'

const HELP = `Usage: dayjar <command> [options]

Commands:
  serve    Start the web app and HTTP API
  mcp      Start the MCP server on stdin and stdout

Options:
  --port <number>      Port for serve (PORT, default 4180)
  --host <address>     Address for serve (HOST, default 127.0.0.1)
  --data-dir <path>    Folder of the jar (DAYJAR_DATA_DIR, default ~/.dayjar)
  -h, --help           Show this help

DAYJAR_PUBLIC_URL sets the address used in the widget and the calendar reminder.
`

const WEB_DIR = fileURLToPath(new URL('../web', import.meta.url))

function serve(options) {
  const port = parseInteger(options.port ?? process.env.PORT, 'port', {
    min: 0,
    max: 65535,
    fallback: 4180,
  })
  const host = options.host ?? (process.env.HOST || '127.0.0.1')
  const store = new DayjarStore({ dataDir: options['data-dir'] })
  store.seedIfFresh(localDateString(new Date()))
  const server = createAppServer({
    store,
    webDir: WEB_DIR,
    publicUrl: process.env.DAYJAR_PUBLIC_URL,
  })

  server.on('error', (error) => {
    store.close()
    const reason =
      error.code === 'EADDRINUSE' ? `Port ${port} on ${host} is already in use.` : error.message
    process.stderr.write(`dayjar: ${reason}\n`)
    process.exitCode = 1
  })
  server.listen(port, host, () => {
    const shownHost = host.includes(':') ? `[${host}]` : host
    process.stdout.write(`Dayjar is running at http://${shownHost}:${server.address().port}\n`)
  })
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => {
      server.close(() => store.close())
      server.closeAllConnections()
    })
  }
}

const COMMANDS = {
  serve: {
    options: {
      port: { type: 'string' },
      host: { type: 'string' },
      'data-dir': { type: 'string' },
    },
    run: serve,
  },
  mcp: {
    options: { 'data-dir': { type: 'string' } },
    run: (options) => runMcpServer({ dataDir: options['data-dir'] }),
  },
}

async function main([name, ...args]) {
  if (name === undefined || name === '--help' || name === '-h') {
    process.stdout.write(HELP)
    return
  }
  if (!Object.hasOwn(COMMANDS, name)) throw new ValidationError(`Unknown command: ${name}`)
  const command = COMMANDS[name]
  const { values } = parseArgs({
    args,
    options: { ...command.options, help: { type: 'boolean', short: 'h' } },
  })
  if (values.help) process.stdout.write(HELP)
  else await command.run(values)
}

main(process.argv.slice(2)).catch((error) => {
  const isUsageError =
    error instanceof ValidationError || error.code?.startsWith('ERR_PARSE_ARGS')
  process.stderr.write(
    isUsageError ? `dayjar: ${error.message}\nRun dayjar --help for usage.\n` : `${error.stack}\n`,
  )
  process.exitCode = isUsageError ? 2 : 1
})
