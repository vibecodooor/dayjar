import { addDays, yearOf } from './domain.mjs'

// Fictional starter content. Each entry is dated relative to the day the jar is
// created, always before it, so the jar is never seeded into the future and
// today still waits for its first memory.
const SAMPLES = [
  {
    id: 'sample-01',
    daysAgo: 1,
    tone: 'calm',
    source: 'reflection',
    en: {
      title: 'The long way home',
      note: 'I got off two stops early and walked. Nobody needed anything from me for twenty minutes. I noticed the bakery has painted its door green.',
      promptQuestion: 'When did today feel unhurried?',
      aiSummary: 'You finished your last meeting early and left the office before five.',
      tags: ['walks', 'evening'],
    },
    de: {
      title: 'Der längere Heimweg',
      note: 'Ich bin zwei Stationen früher ausgestiegen und zu Fuß gegangen. Zwanzig Minuten lang wollte niemand etwas von mir. Die Bäckerei hat ihre Tür grün gestrichen.',
      promptQuestion: 'Wann hat sich der Tag heute ruhig angefühlt?',
      aiSummary: 'Dein letztes Treffen war früher zu Ende, und du bist vor fünf aus dem Büro gegangen.',
      tags: ['Spaziergänge', 'Abend'],
    },
  },
  {
    id: 'sample-02',
    daysAgo: 2,
    tone: 'grateful',
    source: 'user',
    en: {
      title: 'Soup from next door',
      note: 'My neighbor heard me coughing through the wall and left a pot of soup at my door. The note said “no need to return the pot this week”.',
      tags: ['neighbors', 'food'],
    },
    de: {
      title: 'Suppe von nebenan',
      note: 'Meine Nachbarin hat mich durch die Wand husten gehört und mir einen Topf Suppe vor die Tür gestellt. Auf dem Zettel stand: „Der Topf hat Zeit bis nächste Woche.“',
      tags: ['Nachbarschaft', 'Essen'],
    },
  },
  {
    id: 'sample-03',
    daysAgo: 3,
    tone: 'proud',
    source: 'user',
    en: {
      title: 'I said no',
      note: 'I turned down a project I would have said yes to last year. My voice shook a little. The evening was mine.',
      tags: ['work', 'boundaries'],
    },
    de: {
      title: 'Ich habe Nein gesagt',
      note: 'Ich habe ein Projekt abgelehnt, das ich letztes Jahr noch angenommen hätte. Meine Stimme hat ein bisschen gezittert. Der Abend gehörte mir.',
      tags: ['Arbeit', 'Grenzen'],
    },
  },
  {
    id: 'sample-04',
    daysAgo: 8,
    tone: 'spark',
    source: 'user',
    en: {
      title: 'An idea in the shower',
      note: 'The ending of the story came to me while I was rinsing my hair. I wrote it on the bathroom mirror with a wet finger so I would not lose it.',
      tags: ['writing', 'ideas'],
    },
    de: {
      title: 'Eine Idee unter der Dusche',
      note: 'Beim Haarewaschen fiel mir das Ende der Geschichte ein. Ich habe es mit nassem Finger auf den Badezimmerspiegel geschrieben, damit es nicht verschwindet.',
      tags: ['Schreiben', 'Ideen'],
    },
  },
  {
    id: 'sample-05',
    daysAgo: 15,
    tone: 'tender',
    source: 'reflection',
    en: {
      title: 'Grandpa’s handwriting',
      note: 'I found his recipe card in the cookbook. He crossed out “sugar” and wrote “more sugar”. I laughed out loud alone in the kitchen, and then I baked it.',
      promptQuestion: 'What made you smile when nobody was watching?',
      aiSummary: 'You sorted the kitchen shelf and baked a cake in the afternoon.',
      tags: ['family', 'food'],
    },
    de: {
      title: 'Opas Handschrift',
      note: 'Im Kochbuch lag seine Rezeptkarte. Er hat „Zucker“ durchgestrichen und „mehr Zucker“ hingeschrieben. Ich habe allein in der Küche laut gelacht und den Kuchen dann gebacken.',
      promptQuestion: 'Worüber hast du gelächelt, als niemand hingesehen hat?',
      aiSummary: 'Du hast das Küchenregal sortiert und am Nachmittag einen Kuchen gebacken.',
      tags: ['Familie', 'Essen'],
    },
  },
  {
    id: 'sample-06',
    daysAgo: 27,
    tone: 'calm',
    source: 'user',
    en: {
      title: 'Phone in the drawer',
      note: 'I read for an hour without checking anything. It took ten minutes before my hand stopped reaching for the phone.',
      tags: ['reading', 'evening'],
    },
    de: {
      title: 'Das Handy in der Schublade',
      note: 'Ich habe eine Stunde gelesen, ohne irgendetwas nachzusehen. Nach zehn Minuten hat meine Hand aufgehört, nach dem Handy zu greifen.',
      tags: ['Lesen', 'Abend'],
    },
  },
  {
    id: 'sample-07',
    daysAgo: 44,
    tone: 'proud',
    source: 'user',
    en: {
      title: 'Ten lengths without stopping',
      note: 'In my first swimming lesson I held on to the edge the whole time. Today I swam ten lengths, slowly, and did not count until the last one.',
      tags: ['swimming', 'learning'],
    },
    de: {
      title: 'Zehn Bahnen ohne Pause',
      note: 'In der ersten Schwimmstunde habe ich mich nur am Rand festgehalten. Heute bin ich zehn Bahnen geschwommen, langsam, und habe erst bei der letzten mitgezählt.',
      tags: ['Schwimmen', 'Lernen'],
    },
  },
  {
    id: 'sample-08',
    daysAgo: 63,
    tone: 'grateful',
    source: 'ai_summary',
    en: {
      title: 'A table for six',
      note: 'You cooked for five friends, borrowed two chairs and stayed at the table until midnight. The dishes waited until morning.',
      tags: ['friends', 'food'],
    },
    de: {
      title: 'Ein Tisch für sechs',
      note: 'Du hast für fünf Freunde gekocht, zwei Stühle ausgeliehen und bis Mitternacht am Tisch gesessen. Der Abwasch blieb bis zum Morgen stehen.',
      tags: ['Freunde', 'Essen'],
    },
  },
  {
    id: 'sample-09',
    daysAgo: 85,
    tone: 'spark',
    source: 'user',
    en: {
      title:
        'The afternoon we missed the train, found a tiny museum of clocks and decided that being late was the best plan we had',
      note: 'The next train was two hours away, so we walked until we saw a hand-painted sign for a clock museum. It was one room. The owner winds every clock himself, and none of them agree on the time.\n\nHe asked which one we trusted. We each pointed at a different clock. He nodded as if that were the correct answer and made us tea on a camping stove between two grandfather clocks.\n\nWhen they all struck four, they did it over the space of about six minutes. It sounded like rain starting. Nobody spoke. I have been to big museums and remember almost nothing from them, but I could draw this room from memory: the smell of oil, the ladder, the drawer full of tiny hands.\n\nWe caught the later train with a minute to spare. On the way back we agreed to miss one on purpose next time.',
      tags: ['travel', 'friends', 'detours'],
    },
    de: {
      title:
        'Der Nachmittag, an dem wir den Zug verpassten, ein winziges Uhrenmuseum fanden und beschlossen, öfter zu spät zu sein',
      note: 'Der nächste Zug kam erst in zwei Stunden, also gingen wir los, bis wir ein handgemaltes Schild für ein Uhrenmuseum sahen. Es war ein einziger Raum. Der Besitzer zieht jede Uhr selbst auf, und keine zeigt dieselbe Zeit.\n\nEr fragte, welcher wir vertrauen. Jeder von uns zeigte auf eine andere. Er nickte, als wäre das die richtige Antwort, und kochte uns zwischen zwei Standuhren Tee auf einem Campingkocher.\n\nAls sie alle vier Uhr schlugen, dauerte das ungefähr sechs Minuten. Es klang wie einsetzender Regen. Niemand sagte etwas. Aus großen Museen weiß ich fast nichts mehr, aber diesen Raum könnte ich aus dem Kopf zeichnen: den Geruch von Öl, die Leiter, die Schublade voller winziger Zeiger.\n\nDen späteren Zug haben wir eine Minute vor der Abfahrt erreicht. Auf dem Rückweg haben wir ausgemacht, den nächsten absichtlich zu verpassen.',
      tags: ['Reisen', 'Freunde', 'Umwege'],
    },
  },
  {
    id: 'sample-10',
    daysAgo: 112,
    tone: 'tender',
    source: 'user',
    en: {
      title: 'A small hand',
      note: 'My niece took my hand at the crossing without looking up from her story. She let go on the other side, still talking.',
      tags: ['family'],
    },
    de: {
      title: 'Eine kleine Hand',
      note: 'Meine Nichte hat an der Kreuzung meine Hand genommen, ohne ihre Geschichte zu unterbrechen. Auf der anderen Seite ließ sie los und redete weiter.',
      tags: ['Familie'],
    },
  },
  {
    id: 'sample-11',
    daysAgo: 140,
    tone: 'calm',
    source: 'user',
    en: {
      title: 'Rain on the roof window',
      note: 'I woke up before the alarm and listened to the rain for a while. Nothing else happened, and that was the good part.',
      tags: ['morning', 'rain'],
    },
    de: {
      title: 'Regen auf dem Dachfenster',
      note: 'Ich bin vor dem Wecker aufgewacht und habe eine Weile dem Regen zugehört. Sonst ist nichts passiert, und genau das war schön.',
      tags: ['Morgen', 'Regen'],
    },
  },
  {
    id: 'sample-12',
    daysAgo: 171,
    tone: 'grateful',
    source: 'reflection',
    en: {
      title: 'The apology I did not expect',
      note: 'She called and said, “You were right, and I was unkind.” I did not know how much I had been carrying until I could put it down.',
      promptQuestion: 'What feels lighter tonight than it did this morning?',
      aiSummary: 'You had a long phone call in the afternoon and went to bed early.',
      tags: ['friends', 'courage'],
    },
    de: {
      title: 'Eine unerwartete Entschuldigung',
      note: 'Sie rief an und sagte: „Du hattest recht, und ich war unfreundlich.“ Wie viel ich mit mir herumgetragen hatte, habe ich erst gemerkt, als ich es ablegen konnte.',
      promptQuestion: 'Was fühlt sich heute Abend leichter an als heute früh?',
      aiSummary: 'Du hast am Nachmittag lange telefoniert und bist früh schlafen gegangen.',
      tags: ['Freunde', 'Mut'],
    },
  },
  {
    id: 'sample-13',
    daysAgo: 205,
    tone: 'proud',
    source: 'user',
    en: {
      title: 'The shelf is level',
      note: 'It took three attempts, two trips to the hardware store and one borrowed drill. I keep putting a marble on it to check.',
      tags: ['home', 'learning'],
    },
    de: {
      title: 'Das Regal hängt gerade',
      note: 'Drei Versuche, zwei Fahrten zum Baumarkt und eine geliehene Bohrmaschine. Ich lege immer wieder eine Murmel darauf, um es zu prüfen.',
      tags: ['Zuhause', 'Lernen'],
    },
  },
  {
    id: 'sample-14',
    daysAgo: 243,
    tone: 'spark',
    source: 'user',
    en: {
      title: 'The first tomato',
      note: 'One plant on the balcony, one tomato, size of a thumbnail. We cut it into four pieces and ate it standing up.',
      tags: ['garden', 'food'],
    },
    de: {
      title: 'Die erste Tomate',
      note: 'Eine Pflanze auf dem Balkon, eine Tomate, so groß wie ein Daumennagel. Wir haben sie geviertelt und im Stehen gegessen.',
      tags: ['Garten', 'Essen'],
    },
  },
]

const SAMPLE_CHECK_IN = {
  en: {
    aiSummary:
      'You finished the draft you had been putting off, ate lunch outside and called an old friend on the way home.',
    promptQuestion: 'Which moment from today would you like to find again in a year?',
    sourceTopics: ['writing', 'lunch outside', 'phone call'],
  },
  de: {
    aiSummary:
      'Du hast den lange aufgeschobenen Entwurf fertig geschrieben, draußen zu Mittag gegessen und auf dem Heimweg mit einer alten Freundin telefoniert.',
    promptQuestion: 'Welchen Moment von heute möchtest du in einem Jahr wiederfinden?',
    sourceTopics: ['Schreiben', 'Mittagessen draußen', 'Telefonat'],
  },
}

const SAMPLES_BY_ID = new Map(SAMPLES.map((sample) => [sample.id, sample]))

/** Samples are stored once. Their text follows the reader's language. */
export function localizeMemory(memory, lang) {
  const sample = memory.isSample ? SAMPLES_BY_ID.get(memory.id) : undefined
  return sample ? { ...memory, ...sample[lang] } : memory
}

export function localizeCheckIn(checkIn, lang) {
  return checkIn.isSample ? { ...checkIn, ...SAMPLE_CHECK_IN[lang], language: lang } : checkIn
}

export function buildSamples(todayDate) {
  const memories = SAMPLES.map(({ id, daysAgo, tone, source, en }) => {
    const date = addDays(todayDate, -daysAgo)
    const timestamp = `${date}T19:00:00.000Z`
    return {
      id,
      date,
      year: yearOf(date),
      title: en.title,
      note: en.note,
      aiSummary: en.aiSummary ?? null,
      promptQuestion: en.promptQuestion ?? null,
      tone,
      source,
      tags: en.tags,
      isSample: true,
      createdAt: timestamp,
      updatedAt: timestamp,
    }
  })
  const checkIn = {
    date: todayDate,
    ...SAMPLE_CHECK_IN.en,
    language: 'en',
    isSample: true,
    updatedAt: `${todayDate}T17:00:00.000Z`,
  }
  return { memories, checkIns: [checkIn] }
}
