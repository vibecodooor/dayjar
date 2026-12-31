import { state } from './state.mjs'

export const TONES = ['calm', 'grateful', 'spark', 'tender', 'proud']

const TEXT = {
  en: {
    locale: 'en-US',
    tabs: { today: 'Today', jar: 'Jar', year: 'Year' },
    views: 'Views',
    connect: 'Connect',
    close: 'Close',
    undo: 'Undo',
    retry: 'Try again',
    save: 'Save',
    cancel: 'Cancel',
    sample: 'Sample',
    tone: 'Tone',
    tones: { calm: 'Calm', grateful: 'Grateful', spark: 'Spark', tender: 'Tender', proud: 'Proud' },
    memories: (n) => (n === 1 ? '1 memory' : `${n} memories`),
    jarOf: (n, year) => `Jar with ${n === 1 ? '1 memory' : `${n} memories`} from ${year}`,

    draw: 'Draw a memory',
    drawFrom: (year) => `Draw from ${year}`,
    drawAnother: 'Draw another',
    clearSamples: (n) => (n === 1 ? 'Clear 1 sample' : `Clear ${n} samples`),
    samplesCleared: 'Samples cleared',

    todaySummary: 'Today’s summary',
    addSummary: 'Add today’s AI summary',
    replaceSummary: 'Replace',
    summaryField: 'What happened today',
    questionField: 'Question to answer',
    openQuestion: 'What would you like to keep from today?',
    notePlaceholder: 'A sentence or two…',
    fold: 'Fold into jar',
    kept: 'Kept for today',
    addAnother: 'Add another moment',
    anotherQuestion: 'What else would you like to keep?',
    week: 'Last seven days',
    dayKept: (day) => `${day}, kept`,
    dayOpen: (day) => `${day}, open`,
    streak: (n) => (n === 1 ? '1 day in a row' : `${n} days in a row`),

    search: (year) => `Search ${year}`,
    year: 'Year',
    month: 'Month',
    allMonths: 'All months',
    noMatch: 'No memories match.',
    resetFilters: 'Reset filters',
    emptyYear: (year) => `No memories in ${year} yet.`,
    writeFirst: 'Write one',

    unseal: (year) => `Unseal ${year}`,
    slipsKept: 'Slips kept',
    activeDays: 'Active days',
    longestStreak: 'Longest streak',
    dayUnit: (n) => (n === 1 ? 'day' : 'days'),
    byMonth: 'Slips per month',
    themes: 'Themes',
    questions: 'Questions and reflections',
    booklet: 'Download Markdown booklet',
    json: 'Download JSON',

    aiSummary: 'AI summary',
    edit: 'Edit',
    remove: 'Remove',
    removed: 'Memory removed',
    title: 'Title',
    note: 'Memory',
    tags: 'Tags, separated by commas',
    notSaved: 'Changes not saved',
    keepEditing: 'Keep editing',

    offline: 'Dayjar is not running.',
    startIt: 'Start it on your computer with npm start.',
    errors: {
      offline: 'Dayjar is not running. Your text is still here.',
      gone: 'This memory was removed in the meantime.',
      rejected: 'Dayjar could not save this.',
      tags: 'Use up to 12 tags with up to 40 characters each.',
    },
    undoFailed: 'Dayjar could not undo this.',

    copy: 'Copy',
    copied: 'Copied',
    connectTabs: { ai: 'AI (MCP)', iphone: 'iPhone', mac: 'Mac', reminder: 'Calendar' },
    aiTitle: 'Let your AI write the evening summary',
    client: 'AI app',
    runInTerminal: 'Run in Terminal',
    addTo: (file) => `Add to ${file}`,
    eveningPrompt: 'Ask this in the evening, or schedule it',
    prompt:
      'Look at what we worked on today. Save a summary of my day to Dayjar in two or three sentences, addressed to me, with one open question I can answer in a minute. Leave out private details about other people. Do not add a memory. I will answer in Dayjar myself.',
    iphoneTitle: 'Dayjar on your iPhone',
    localOnly:
      'This address only works on this computer. To reach Dayjar from your iPhone, start it with the command below, then open it on your iPhone at this computer’s network address. There is no login, so everyone on the same network can read and change your jar.',
    iphoneApp: 'Open this page in Safari on your iPhone. Choose Share, then Add to Home Screen.',
    iphoneScript: 'For the widget, install the free app Scriptable and paste this script into a new script named Dayjar.',
    copyScript: 'Copy widget script',
    iphoneWidget: 'Add a small or medium Scriptable widget to your Home Screen and choose Dayjar as its script.',
    scriptable: 'Scriptable in the App Store',
    widgetPreview: 'Widget preview',
    widgetStatus: { awaiting_summary: 'Open', prompt_waiting: 'Waiting', kept: 'Kept' },
    macTitle: 'Dayjar in the Mac menu bar',
    macInstall: 'Install SwiftBar, open it and choose a plugin folder.',
    swiftbar: 'Get SwiftBar',
    macRun: 'Run this in Terminal, then choose Refresh All in SwiftBar.',
    reminderTitle: 'Daily calendar reminder',
    reminderTime: 'Time',
    reminderAdd: 'Download calendar event',
  },
  de: {
    locale: 'de-DE',
    tabs: { today: 'Heute', jar: 'Glas', year: 'Rückblick' },
    views: 'Ansichten',
    connect: 'Verbinden',
    close: 'Schließen',
    undo: 'Rückgängig',
    retry: 'Noch einmal versuchen',
    save: 'Speichern',
    cancel: 'Abbrechen',
    sample: 'Beispiel',
    tone: 'Stimmung',
    tones: { calm: 'Ruhig', grateful: 'Dankbar', spark: 'Funke', tender: 'Zart', proud: 'Stolz' },
    memories: (n) => (n === 1 ? '1 Erinnerung' : `${n} Erinnerungen`),
    jarOf: (n, year) => `Glas mit ${n === 1 ? '1 Erinnerung' : `${n} Erinnerungen`} aus ${year}`,

    draw: 'Erinnerung ziehen',
    drawFrom: (year) => `Erinnerung aus ${year} ziehen`,
    drawAnother: 'Noch eine ziehen',
    clearSamples: (n) => (n === 1 ? '1 Beispiel entfernen' : `${n} Beispiele entfernen`),
    samplesCleared: 'Beispiele entfernt',

    todaySummary: 'Dein Tag in Kürze',
    addSummary: 'KI-Zusammenfassung von heute hinzufügen',
    replaceSummary: 'Ersetzen',
    summaryField: 'Was heute passiert ist',
    questionField: 'Reflexionsfrage',
    openQuestion: 'Was möchtest du von heute behalten?',
    notePlaceholder: 'Ein, zwei Sätze…',
    fold: 'Ins Glas legen',
    kept: 'Für heute bewahrt',
    addAnother: 'Weiteren Moment hinzufügen',
    anotherQuestion: 'Was möchtest du noch behalten?',
    week: 'Die letzten sieben Tage',
    dayKept: (day) => `${day}, bewahrt`,
    dayOpen: (day) => `${day}, offen`,
    streak: (n) => (n === 1 ? '1 Tag in Folge' : `${n} Tage in Folge`),

    search: (year) => `${year} durchsuchen`,
    year: 'Jahr',
    month: 'Monat',
    allMonths: 'Alle Monate',
    noMatch: 'Keine passenden Erinnerungen.',
    resetFilters: 'Filter zurücksetzen',
    emptyYear: (year) => `Noch keine Erinnerungen aus ${year}.`,
    writeFirst: 'Eine schreiben',

    unseal: (year) => `${year} öffnen`,
    slipsKept: 'Zettel im Glas',
    activeDays: 'Aktive Tage',
    longestStreak: 'Längste Serie',
    dayUnit: (n) => (n === 1 ? 'Tag' : 'Tage'),
    byMonth: 'Zettel pro Monat',
    themes: 'Themen',
    questions: 'Fragen und Antworten',
    booklet: 'Als Markdown-Heft laden',
    json: 'Als JSON laden',

    aiSummary: 'KI-Zusammenfassung',
    edit: 'Bearbeiten',
    remove: 'Entfernen',
    removed: 'Erinnerung entfernt',
    title: 'Titel',
    note: 'Erinnerung',
    tags: 'Schlagwörter, mit Komma getrennt',
    notSaved: 'Änderungen nicht gespeichert',
    keepEditing: 'Weiter bearbeiten',

    offline: 'Dayjar läuft gerade nicht.',
    startIt: 'Starte es auf deinem Computer mit npm start.',
    errors: {
      offline: 'Dayjar läuft gerade nicht. Dein Text ist noch da.',
      gone: 'Diese Erinnerung wurde inzwischen entfernt.',
      rejected: 'Dayjar konnte das nicht speichern.',
      tags: 'Höchstens 12 Schlagwörter mit je 40 Zeichen.',
    },
    undoFailed: 'Dayjar konnte das nicht rückgängig machen.',

    copy: 'Kopieren',
    copied: 'Kopiert',
    connectTabs: { ai: 'KI (MCP)', iphone: 'iPhone', mac: 'Mac', reminder: 'Kalender' },
    aiTitle: 'Lass deine KI den Tag zusammenfassen',
    client: 'KI-App',
    runInTerminal: 'Im Terminal ausführen',
    addTo: (file) => `In ${file} einfügen`,
    eveningPrompt: 'Abends fragen oder als tägliche Aufgabe planen',
    prompt:
      'Sieh dir an, woran wir heute gearbeitet haben. Speichere in Dayjar eine Zusammenfassung meines Tages in zwei oder drei Sätzen, in der Du-Form und auf Deutsch (lang: de), dazu eine offene Frage, die ich in einer Minute beantworten kann. Lass private Details über andere Menschen weg. Lege keine Erinnerung an. Ich antworte selbst in Dayjar.',
    iphoneTitle: 'Dayjar auf deinem iPhone',
    localOnly:
      'Diese Adresse funktioniert nur auf diesem Computer. Damit dein iPhone Dayjar erreicht, starte es mit dem Befehl unten und öffne es am iPhone über die Netzwerkadresse dieses Computers. Es gibt keine Anmeldung. Alle im selben Netzwerk können dein Glas lesen und ändern.',
    iphoneApp: 'Öffne diese Seite am iPhone in Safari. Tippe auf „Teilen“ und dann auf „Zum Home-Bildschirm“.',
    iphoneScript: 'Installiere für das Widget die kostenlose App Scriptable und füge dieses Skript als neues Skript namens Dayjar ein.',
    copyScript: 'Widget-Skript kopieren',
    iphoneWidget: 'Lege ein kleines oder mittleres Scriptable-Widget auf den Home-Bildschirm und wähle Dayjar als Skript.',
    scriptable: 'Scriptable im App Store',
    widgetPreview: 'Vorschau des Widgets',
    widgetStatus: { awaiting_summary: 'Offen', prompt_waiting: 'Frage bereit', kept: 'Bewahrt' },
    macTitle: 'Dayjar in der Mac-Menüleiste',
    macInstall: 'Installiere SwiftBar, öffne es und wähle einen Plugin-Ordner.',
    swiftbar: 'SwiftBar laden',
    macRun: 'Führe das im Terminal aus und wähle in SwiftBar „Refresh All“.',
    reminderTitle: 'Tägliche Erinnerung im Kalender',
    reminderTime: 'Uhrzeit',
    reminderAdd: 'Kalendereintrag laden',
  },
}

export const t = () => TEXT[state.lang]

const toUtc = (date) => new Date(`${date}T00:00:00Z`)

/** A day is a plain YYYY-MM-DD string, so it is formatted without any time zone shift. */
export const formatDate = (date, options) =>
  new Intl.DateTimeFormat(t().locale, { timeZone: 'UTC', ...options }).format(toUtc(date))

const shortDates = new Map()

export function shortDate(date) {
  const { locale } = t()
  if (!shortDates.has(locale)) {
    shortDates.set(locale, new Intl.DateTimeFormat(locale, {
      timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric',
    }))
  }
  return shortDates.get(locale).format(toUtc(date))
}

export const longDate = (date) => formatDate(date, { month: 'long', day: 'numeric', year: 'numeric' })

export const dateRange = (first, last) =>
  new Intl.DateTimeFormat(t().locale, { timeZone: 'UTC', month: 'long', day: 'numeric' }).formatRange(
    toUtc(first),
    toUtc(last),
  )

export const monthName = (month, width = 'long') =>
  formatDate(`2026-${String(month).padStart(2, '0')}-01`, { month: width })

export const daysInYear = (year) => (Date.UTC(year + 1, 0) - Date.UTC(year, 0)) / 86_400_000

export const errorText = (error) => (error.field === 'tags' ? t().errors.tags : t().errors[error.reason]) ?? t().errors.rejected
