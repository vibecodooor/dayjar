// Dayjar widget for Scriptable, in the small and medium size.
// Set the address where your iPhone reaches Dayjar and your language, 'en' or 'de'.
const DAYJAR_URL = 'http://127.0.0.1:4180'
const LANG = 'en'

const COLORS = {
  paper: new Color('#f2efea'),
  ink: new Color('#152b2d'),
  accent: new Color('#2d5a4a'),
  muted: new Color('#5f6666'),
  open: new Color('#8b8a80'),
}

const TEXT = {
  en: {
    status: { awaiting_summary: 'Open', prompt_waiting: 'Waiting', kept: 'Kept' },
    streak: (n) => (n === 1 ? '1 day in a row' : `${n} days in a row`),
    offline: 'Dayjar is not reachable.',
  },
  de: {
    status: { awaiting_summary: 'Offen', prompt_waiting: 'Frage bereit', kept: 'Bewahrt' },
    streak: (n) => (n === 1 ? '1 Tag in Folge' : `${n} Tage in Folge`),
    offline: 'Dayjar ist nicht erreichbar.',
  },
}[LANG]

const REFRESH_MINUTES = 20

const daysInYear = (year) => (Date.UTC(year + 1, 0) - Date.UTC(year, 0)) / 86400000

async function loadDay() {
  const request = new Request(`${DAYJAR_URL}/api/widget?lang=${LANG}`)
  request.timeoutInterval = 10
  try {
    return await request.loadJSON()
  } catch {
    return null
  }
}

function addText(stack, text, font, color) {
  const line = stack.addText(text)
  line.font = font
  line.textColor = color
  return line
}

function addWeek(stack, weekRhythm) {
  const row = stack.addStack()
  row.centerAlignContent()
  row.spacing = 7
  for (const { kept, isToday } of weekRhythm) {
    const symbol = SFSymbol.named(kept ? 'circle.fill' : 'circle')
    symbol.applyFont(Font.systemFont(12))
    const dot = row.addImage(symbol.image)
    dot.imageSize = new Size(isToday ? 12 : 9, isToday ? 12 : 9)
    dot.tintColor = kept ? COLORS.accent : COLORS.open
  }
  return row
}

function buildWidget(day, isMedium) {
  const widget = new ListWidget()
  widget.backgroundColor = COLORS.paper
  widget.url = DAYJAR_URL
  widget.setPadding(16, 16, 16, 16)
  widget.refreshAfterDate = new Date(Date.now() + REFRESH_MINUTES * 60000)

  if (!day) {
    addText(widget, 'Dayjar', new Font('Optima-Regular', 20), COLORS.ink)
    widget.addSpacer(6)
    addText(widget, TEXT.offline, Font.systemFont(13), COLORS.muted)
    return widget
  }

  const top = widget.addStack()
  top.centerAlignContent()
  addText(top, String(day.jarCount), Font.mediumMonospacedDigitSystemFont(15), COLORS.ink)
  addText(
    top,
    ` / ${daysInYear(day.year)}`,
    Font.regularMonospacedDigitSystemFont(13),
    COLORS.muted,
  )
  top.addSpacer()
  addText(
    top,
    TEXT.status[day.kind],
    Font.mediumSystemFont(13),
    day.kind === 'kept' ? COLORS.accent : COLORS.muted,
  )

  widget.addSpacer(8)
  const headline = addText(
    widget,
    day.headline,
    new Font('Optima-Regular', isMedium ? 22 : 17),
    COLORS.ink,
  )
  headline.lineLimit = isMedium ? 3 : 4
  headline.minimumScaleFactor = 0.8
  widget.addSpacer()

  const bottom = widget.addStack()
  bottom.centerAlignContent()
  addWeek(bottom, day.weekRhythm)
  if (isMedium && day.streakDays > 0) {
    bottom.addSpacer()
    addText(bottom, TEXT.streak(day.streakDays), Font.systemFont(13), COLORS.muted)
  }
  return widget
}

const widget = buildWidget(await loadDay(), config.widgetFamily === 'medium')
if (config.runsInWidget) Script.setWidget(widget)
else await widget.presentSmall()
Script.complete()
