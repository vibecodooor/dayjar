#!/bin/bash
# <xbar.title>Dayjar</xbar.title>
# <xbar.version>v1.0</xbar.version>
# <xbar.desc>Shows how many memories your jar holds and today's question.</xbar.desc>
# <xbar.dependencies>bash,curl,osascript</xbar.dependencies>
# <xbar.var>string(DAYJAR_URL="http://127.0.0.1:4180"): Address of Dayjar</xbar.var>
# <xbar.var>select(DAYJAR_LANG="en"): Language [en, de]</xbar.var>

DAYJAR_URL="${DAYJAR_URL:-http://127.0.0.1:4180}"
DAYJAR_LANG="${DAYJAR_LANG:-en}"

/usr/bin/curl -fsS --max-time 5 "$DAYJAR_URL/api/widget?lang=$DAYJAR_LANG" 2>/dev/null |
  /usr/bin/osascript -l JavaScript -e '
ObjC.import("Foundation")

const TEXT = {
  en: {
    open: "Open Dayjar",
    offline: "Dayjar is not running",
    streak: (n) => (n === 1 ? "1 day in a row" : `${n} days in a row`),
  },
  de: {
    open: "Dayjar öffnen",
    offline: "Dayjar läuft gerade nicht",
    streak: (n) => (n === 1 ? "1 Tag in Folge" : `${n} Tage in Folge`),
  },
}

// A bar starts the options of a menu line and a line break starts a new one.
const plain = (text) => text.replace(/\s+/g, " ").replace(/\|/g, "¦").trim()

function wrap(text, width) {
  const lines = [""]
  for (const word of plain(text).split(" ")) {
    const line = lines[lines.length - 1]
    if (line && line.length + word.length >= width) lines.push(word)
    else lines[lines.length - 1] = line ? `${line} ${word}` : word
  }
  return lines
}

function run([address, lang]) {
  const text = TEXT[lang] || TEXT.en
  const open = `${text.open} | href=${address}`
  const input = $.NSFileHandle.fileHandleWithStandardInput.readDataToEndOfFile
  const body = $.NSString.alloc.initWithDataEncoding(input, $.NSUTF8StringEncoding).js
  if (!body) return ["◯", "---", text.offline].join("\n")

  const day = JSON.parse(body)
  const week = day.weekRhythm.map(({ kept }) => (kept ? "●" : "○")).join(" ")
  return [
    `${day.kind === "kept" ? "●" : "◯"} ${day.jarCount}`,
    "---",
    ...wrap(day.headline, 44).map((line) => `${line} | size=15 href=${address}`),
    "---",
    week,
    ...(day.streakDays > 0 ? [text.streak(day.streakDays)] : []),
    "---",
    open,
  ].join("\n")
}
' "$DAYJAR_URL" "$DAYJAR_LANG"
