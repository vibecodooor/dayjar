# Dayjar Design & Technical Specification

## Visual Direction

Inspired by the serene, tactile editorial restraint of ambi.ai and Apple hardware/software minimalism: warm linen paper, deep forest-teal ink, botanical sage accents, frosted glass depth, generous whitespace, hairline rules, and one memorable centerpiece object — **the glass memory jar**.

### Color Tokens

| Token | Value | Role |
|---|---|---|
| `--paper` | `#f2efea` | Primary warm linen ground |
| `--paper-raised` | `#ffffff` | Unfolded paper slips, crisp sheets |
| `--surface` | `#e7e3db` | Recessed warm stone surface |
| `--surface-hover` | `#ebe8e1` | Subtle interactive surface |
| `--ink` | `#152b2d` | Primary deep forest-teal ink |
| `--ink-strong` | `#1e1e1e` | High-emphasis numerals & headings |
| `--muted` | `#5f6666` | Secondary metadata (WCAG AA >= 4.5:1 on `#f2efea`) |
| `--accent` | `#2d5a4a` | Primary botanical forest sage action |
| `--accent-strong` | `#234839` | Hover/pressed accent |
| `--sage` | `#4f7063` | Quiet editorial secondary voice |
| `--line` | `#dcd8cf` | Hairline 1px rules |
| `--frost` | `rgba(255, 255, 255, 0.56)` | Frosted glass panels (`backdrop-filter: blur(16px)`) |
| `--slip-calm` | `#e4eae3` | Mint linen slip tint |
| `--slip-grateful` | `#dde8d7` | Leaf linen slip tint |
| `--slip-spark` | `#eceefb` | Lavender mist slip tint |
| `--slip-tender` | `#efe6d8` | Warm oat slip tint |
| `--slip-proud` | `#f7f4ee` | Bright linen slip tint |
| `--danger` | `#a3362d` | Destructive actions only |

### Typography

- **Display / Questions / Year Numerals**: `Optima, "Iowan Old Style", "Palatino Linotype", Georgia, serif` — calm, humanist, luminous editorial presence without heavy bookish clutter.
- **UI & Body**: `-apple-system, BlinkMacSystemFont, "SF Pro Text", "Helvetica Neue", system-ui, sans-serif` — Apple-native clarity and effortless legibility.
- **Tabular Numerals**: `font-variant-numeric: tabular-nums` on every counter (`142 / 365`, dates, streak counts).
- **Scale**: At most 5 clear steps (`13px`, `15px`, `17px`, `24px`, `40px+` display).

### Layout & Responsive / Foldable Posture

- **390px (iPhone compact)**: Single column. Top quiet bar (`Dayjar` wordmark, subtle `EN / DE` switch, Connect icon button). Hero Glass Jar + Today's Reflection surface above the fold so the user sees today's question and composer in the first 5 seconds. Clean 3-tab bottom bar (`Today`, `Jar`, `Year`) with `env(safe-area-inset-bottom)` padding and >= 44×44px touch targets.
- **768px (iPhone Duo unfolded / iPad)**: Balanced two-column split — Glass Jar on the left half (away from center fold hinge), Today's reflection / archive detail on the right half. State (draft, active tab, selected memory, language) survives layout changes.
- **1280px (Mac / Desktop)**: Spacious editorial composition (`max-width: 1120px`, generous breathing room). Left stage: tactile luminous glass jar with interactive floating folded paper slips + draw-a-memory control. Right stage: Today's AI Summary, the single reflection question, minimalist composer, and 7-day quiet rhythm bar.

### Domain & API Contract

#### Core Types (`src/domain.mjs`)

- `TONES`: `'calm' | 'grateful' | 'spark' | 'tender' | 'proud'`
- `SOURCES`: `'user' | 'ai_summary' | 'reflection'`
- `LANGUAGES`: `'en' | 'de'`
- `MemoryEntry`: `{ id, date, year, title, note, aiSummary, promptQuestion, tone, source, tags, isSample, createdAt, updatedAt }`
- `DailyCheckIn`: `{ date, aiSummary, promptQuestion, sourceTopics, language, updatedAt }`
- `TodayState`:
  - `{ kind: 'awaiting_summary' }`
  - `{ kind: 'prompt_waiting', checkIn }`
  - `{ kind: 'kept', entries, checkIn }`

#### HTTP API (`src/http-server.mjs`)

- `GET /api/health` -> `{ ok: true, version }`
- `GET /api/setup` -> `{ mcp: { command, args } | null }` (returns local MCP command on direct loopback requests only)
- `GET /api/today?date=YYYY-MM-DD&lang=en|de` -> TodayState + jarCount + year + weekRhythm + streakDays + sampleCount
- `POST /api/daily-summary` -> Save/update AI daily summary + single reflection question for a date (idempotent)
- `GET /api/memories?year=&month=&tone=&search=&includeSamples=` -> `{ memories, total, years, sampleCount }`
- `POST /api/memories` -> Add a memory slip to the jar
- `PATCH /api/memories/:id` -> Edit note, title, tone, tags
- `DELETE /api/memories/:id` -> Delete a memory (returns deleted item for Undo)
- `POST /api/memories/restore` -> Restore a deleted memory (Undo)
- `POST /api/samples/clear` -> Remove all sample entries (returns cleared entries for Undo)
- `POST /api/samples/restore` -> Restore sample entries
- `GET /api/memories/draw?year=` -> Draw one random memory slip
- `GET /api/review?year=2026` -> Structured End-of-Year review (monthly cadence, tones, themes, prompts & reflections, highlights)
- `GET /api/review/export?year=2026&format=md|json` -> Downloadable End-of-Year keepsake
- `GET /api/widget?lang=en|de` -> Minimal JSON for iOS Scriptable & macOS Menu Bar widgets
- `GET /api/reminder.ics?hour=21&minute=0&lang=en|de` -> Daily evening reflection `.ics` calendar reminder

#### MCP Tools (`src/mcp-server.mjs`, stdio JSON-RPC 2.0)

1. `dayjar_get_today`
2. `dayjar_save_daily_summary`
3. `dayjar_add_memory`
4. `dayjar_list_memories`
5. `dayjar_draw_memory`
6. `dayjar_year_review`

And MCP Resources:
- `dayjar://today`
- `dayjar://year/current`
