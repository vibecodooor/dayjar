import { api, apiUrl } from './api.mjs'
import { h } from './dom.mjs'
import { t } from './i18n.mjs'
import { field } from './parts.mjs'
import { createSheet } from './sheet.mjs'
import { state } from './state.mjs'

const SCRIPTABLE_URL = 'https://apps.apple.com/app/scriptable/id1405459188'
const SWIFTBAR_URL = 'https://swiftbar.app'
const DEFAULT_ORIGIN = 'http://127.0.0.1:4180'
const COPIED_MS = 1600

const shellQuote = (value) =>
  /^[\w@%+=:,./-]+$/.test(value) ? value : `'${value.replaceAll("'", `'\\''`)}'`

const jsonConfig = ({ command, args }) =>
  JSON.stringify({ mcpServers: { dayjar: { command, args } } }, null, 2)

const CLIENTS = [
  {
    name: 'Claude Code',
    target: null,
    config: ({ command, args }) =>
      ['claude mcp add --scope user dayjar --', command, ...args.map(shellQuote)].join(' '),
  },
  {
    name: 'Claude Desktop',
    target: '~/Library/Application Support/Claude/claude_desktop_config.json',
    config: jsonConfig,
  },
  {
    name: 'Codex',
    target: '~/.codex/config.toml',
    // TOML basic strings use the same escapes as JSON.
    config: ({ command, args }) =>
      `[mcp_servers.dayjar]\ncommand = ${JSON.stringify(command)}\nargs = ${JSON.stringify(args)}`,
  },
  { name: 'Cursor', target: '~/.cursor/mcp.json', config: jsonConfig },
]

const DEFAULT_MCP = { command: 'node', args: ['/path/to/dayjar/src/cli.mjs', 'mcp'] }

function isLoopbackUrl(url) {
  try {
    const { hostname } = new URL(url)
    return ['localhost', '127.0.0.1', '::1', '[::1]'].includes(hostname)
  } catch {
    return true
  }
}

/** `navigator.clipboard` is missing on plain http addresses other than localhost. */
async function copyText(text) {
  if (navigator.clipboard) return navigator.clipboard.writeText(text)
  const area = h('textarea', { value: text })
  document.querySelector('dialog[open]').append(area)
  area.select()
  document.execCommand('copy')
  area.remove()
}

function copyButton(label, text, attributes = { class: 'link' }) {
  const button = h(
    'button',
    {
      type: 'button',
      'aria-live': 'polite',
      ...attributes,
      onclick: async () => {
        await copyText(text)
        button.textContent = t().copied
        setTimeout(() => {
          button.textContent = label
        }, COPIED_MS)
      },
    },
    label,
  )
  return button
}

const codeBlock = (text, caption, isProse = false) =>
  h(
    'div',
    { class: 'code', 'data-prose': isProse },
    h('pre', { tabindex: 0 }, text),
    h('footer', {}, h('span', { class: 'small' }, caption), copyButton(t().copy, text)),
  )

/** Tabs with the arrow key behavior screen readers expect. `onSelect` receives the index. */
function tabs(label, names, selected, onSelect) {
  return h(
    'div',
    {
      class: 'segments',
      role: 'tablist',
      'aria-label': label,
      onkeydown: (event) => {
        const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key]
        if (!step) return
        event.preventDefault()
        onSelect((selected + step + names.length) % names.length)
      },
    },
    names.map((name, index) =>
      h(
        'button',
        {
          type: 'button',
          role: 'tab',
          'aria-selected': String(index === selected),
          tabindex: index === selected ? 0 : -1,
          onclick: () => onSelect(index),
        },
        name,
      ),
    ),
  )
}

const external = (href, text) =>
  h('a', { class: 'link', href, target: '_blank', rel: 'noreferrer' }, text)

const step = (...content) => h('li', {}, h('div', {}, ...content))

export function createConnectSheet() {
  const { dialog, show } = createSheet()
  dialog.classList.add('connect-sheet')
  let client = 0

  async function aiPanel() {
    const { mcp } = await api.setup()
    const mcpConfig = mcp ?? DEFAULT_MCP
    const setup = h('div', { class: 'stack' })
    const renderSetup = () => {
      const { config, target } = CLIENTS[client]
      setup.replaceChildren(
        tabs(
          t().client,
          CLIENTS.map(({ name }) => name),
          client,
          (index) => {
            client = index
            renderSetup()
            setup.querySelector('[aria-selected="true"]').focus()
          },
        ),
        codeBlock(config(mcpConfig), target ? t().addTo(target) : t().runInTerminal),
      )
    }
    renderSetup()
    return [
      h('h2', { class: 'title' }, t().aiTitle),
      setup,
      codeBlock(t().prompt, t().eveningPrompt, true),
    ]
  }

  const widgetPreview = ({ headline, kind, jarCount, weekRhythm }) =>
    h(
      'figure',
      { class: 'widget', 'aria-label': t().widgetPreview },
      h(
        'div',
        { class: 'widget-head number' },
        h('span', {}, jarCount),
        h('span', { class: 'small' }, t().widgetStatus[kind]),
      ),
      h('p', { class: 'widget-headline' }, headline),
      h(
        'div',
        { class: 'widget-dots' },
        weekRhythm.map(({ kept }) => h('i', { 'data-kept': kept })),
      ),
    )

  /** The script with the reachable address and language filled in. */
  async function loadWidgetScript(targetUrl) {
    const source = await (await fetch('/widgets/ios-scriptable/DayjarWidget.js')).text()
    return source
      .replace(/^const DAYJAR_URL = .*$/m, () => `const DAYJAR_URL = '${targetUrl}'`)
      .replace(/^const LANG = .*$/m, `const LANG = '${state.lang}'`)
  }

  async function iphonePanel() {
    // Loaded before the press, because Safari only allows copying directly after one.
    const widget = await api.widget()
    const targetUrl = (widget.url || location.origin).replace(/\/+$/, '')
    const loopback = isLoopbackUrl(targetUrl)
    const script = loopback ? '' : await loadWidgetScript(targetUrl)
    return [
      h('h2', { class: 'title' }, t().iphoneTitle),
      loopback && h('p', { class: 'notice' }, t().localOnly),
      loopback && codeBlock('HOST=0.0.0.0 npm start', t().runInTerminal),
      h(
        'ol',
        { class: 'steps' },
        step(h('p', {}, t().iphoneApp)),
        step(
          h('p', {}, t().iphoneScript),
          h(
            'div',
            { class: 'row' },
            copyButton(t().copyScript, script, {
              class: 'button',
              'data-kind': 'quiet',
              disabled: loopback,
            }),
            external(SCRIPTABLE_URL, t().scriptable),
          ),
        ),
        step(h('p', {}, t().iphoneWidget), widgetPreview(widget)),
      ),
    ]
  }

  function menuBarCommand(targetUrl) {
    const script = `${targetUrl}/widgets/macos-menubar/dayjar.5m.sh`
    const settings = [
      targetUrl !== DEFAULT_ORIGIN && `s|${DEFAULT_ORIGIN}|${targetUrl}|`,
      state.lang === 'de' && 's|DAYJAR_LANG:-en|DAYJAR_LANG:-de|',
    ].filter(Boolean)
    const fill = settings.length > 0 ? ` | sed '${settings.join(';')}'` : ''
    return [
      'cd "$(defaults read com.ameba.SwiftBar PluginDirectory)" &&',
      `curl -fsS ${script}${fill} > dayjar.5m.sh &&`,
      'chmod +x dayjar.5m.sh',
    ].join('\n')
  }

  async function macPanel() {
    const { kind, jarCount, url } = await api.widget()
    const targetUrl = (url || location.origin).replace(/\/+$/, '')
    return [
      h('h2', { class: 'title' }, t().macTitle),
      h(
        'p',
        {},
        h('span', { class: 'pill number' }, `${kind === 'kept' ? '●' : '◯'} ${jarCount}`),
      ),
      h(
        'ol',
        { class: 'steps' },
        step(h('p', {}, t().macInstall), external(SWIFTBAR_URL, t().swiftbar)),
        step(h('p', {}, t().macRun), codeBlock(menuBarCommand(targetUrl), 'Terminal')),
      ),
    ]
  }

  function reminderPanel() {
    const link = h('a', { class: 'button', download: true }, t().reminderAdd)
    const time = h('input', {
      class: 'input number',
      type: 'time',
      required: true,
      value: '21:00',
      oninput: () => time.value && setTime(),
    })
    const setTime = () => {
      const [hour, minute] = time.value.split(':').map(Number)
      link.href = apiUrl('/api/reminder.ics', { hour, minute })
    }
    setTime()
    return [
      h('h2', { class: 'title' }, t().reminderTitle),
      field(t().reminderTime, time),
      h('div', { class: 'row' }, link),
    ]
  }

  const PANELS = { ai: aiPanel, iphone: iphonePanel, mac: macPanel, reminder: reminderPanel }
  const names = Object.keys(PANELS)

  return async function openConnect(selected = 0) {
    let content
    try {
      content = await PANELS[names[selected]]()
    } catch (error) {
      if (!error.reason) throw error
      content = [h('p', { class: 'title' }, t().offline), h('p', {}, t().startIt)]
    }
    const wasOpen = dialog.open
    show({
      title: t().connect,
      head: [
        tabs(
          t().connect,
          names.map((name) => t().connectTabs[name]),
          selected,
          openConnect,
        ),
      ],
      content: [h('div', { class: 'stack', role: 'tabpanel' }, content)],
    })
    if (wasOpen) dialog.querySelector('.sheet-head [aria-selected="true"]').focus()
  }
}
