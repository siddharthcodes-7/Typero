export type MonkeyMode = 'time' | 'words' | 'quote' | 'zen' | 'custom'
export type QuoteLengthGroup = 'all' | 'short' | 'medium' | 'long' | 'thicc'

export interface MonkeyLanguageMeta {
  id: string
  label: string
  subtitle: string
  wordCountHint: string
}

export interface MonkeyLanguageFile {
  name: string
  words: string[]
}

export interface MonkeyQuote {
  id: number
  text: string
  source: string
  length: number
}

export interface MonkeyQuotesFile {
  language: string
  groups: [number, number][]
  quotes: MonkeyQuote[]
}

export const MONKEYTYPE_LANGUAGES: readonly MonkeyLanguageMeta[] = [
  { id: 'english', label: 'english', subtitle: 'Default top 200 frequent words', wordCountHint: '200 words' },
  { id: 'english_1k', label: 'english 1k', subtitle: 'Top 1,000 everyday English words', wordCountHint: '1k words' },
  { id: 'english_5k', label: 'english 5k', subtitle: 'Top 5,000 standard vocabulary', wordCountHint: '5k words' },
  { id: 'english_10k', label: 'english 10k', subtitle: 'Top 10,000 extended vocabulary', wordCountHint: '10k words' },
  { id: 'english_25k', label: 'english 25k', subtitle: 'Broad 25,000 English word corpus', wordCountHint: '25k words' },
  { id: 'english_450k', label: 'english 450k', subtitle: 'Large English vocabulary archive', wordCountHint: '450k words' },
  { id: 'english_commonly_misspelled', label: 'english commonly misspelled', subtitle: 'Frequently misspelled words', wordCountHint: '1,729 words' },
  { id: 'english_contractions', label: 'english contractions', subtitle: 'Apostrophes and shortened forms', wordCountHint: '183 words' },
  { id: 'english_doubleletter', label: 'english doubleletter', subtitle: 'Words with repeated letters', wordCountHint: '202 words' },
  { id: 'english_shakespearean', label: 'english shakespearean', subtitle: 'Archaic and literary phrasing', wordCountHint: '193 words' },
  { id: 'english_old', label: 'english old', subtitle: 'Old English vocabulary', wordCountHint: '200 words' },
  { id: 'english_medical', label: 'english medical', subtitle: 'Anatomy and clinical terms', wordCountHint: '580 words' },
  { id: 'english_legal', label: 'english legal', subtitle: 'Legal terms and phrases', wordCountHint: '1,102 words' },
] as const

const languageCache = new Map<string, Promise<MonkeyLanguageFile>>()
let quotesPromise: Promise<MonkeyQuotesFile> | null = null

export function getLanguageMeta(id: string): MonkeyLanguageMeta {
  return MONKEYTYPE_LANGUAGES.find(entry => entry.id === id) ?? MONKEYTYPE_LANGUAGES[0]
}

async function fetchWordList(url: string) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Unable to load word list (${response.status})`)
  return response.json() as Promise<Partial<MonkeyLanguageFile>>
}

function loadLargeWordList(url: string) {
  return new Promise<Partial<MonkeyLanguageFile>>((resolve, reject) => {
    const worker = new Worker(new URL('./wordListWorker.ts', import.meta.url), {type: 'module'})
    worker.onmessage = ({data}) => {
      worker.terminate()
      if (data.error) reject(new Error(data.error))
      else resolve(data.list)
    }
    worker.onerror = () => {
      worker.terminate()
      reject(new Error('Unable to open the word list worker'))
    }
    worker.postMessage(url)
  }).catch(() => fetchWordList(url))
}

export function loadLanguageWords(id: string): Promise<MonkeyLanguageFile> {
  const safeId = MONKEYTYPE_LANGUAGES.some(entry => entry.id === id) ? id : 'english'
  const cached = languageCache.get(safeId)
  if (cached) return cached

  const url = `/data/monkeytype/languages/${safeId}.json`
  const req = (safeId === 'english_450k' ? loadLargeWordList(url) : fetchWordList(url))
    .then(json => {
      // The large list is already tokenized. Avoid a second pass over 450,012 entries.
      const words = !Array.isArray(json.words) ? [] : safeId === 'english_450k' ? json.words :
        json.words.flatMap(word => typeof word === 'string' ? word.trim().split(/(?:,\s+|\s+)/).filter(Boolean) : [])
      if (!words.length) {
        throw new Error(`Invalid word list: ${safeId}`)
      }
      return { name: json.name ?? safeId, words }
    })
    .catch(err => {
      languageCache.delete(safeId)
      throw err
    })

  languageCache.set(safeId, req)
  return req
}

export function loadEnglishQuotes(): Promise<MonkeyQuotesFile> {
  if (quotesPromise) return quotesPromise
  quotesPromise = fetch('/data/monkeytype/quotes/english.json')
    .then(async res => {
      if (!res.ok) throw new Error(`Unable to load quotes (${res.status})`)
      const json = (await res.json()) as Partial<MonkeyQuotesFile>
      if (!Array.isArray(json.quotes) || !Array.isArray(json.groups)) {
        throw new Error('Invalid quotes archive')
      }
      return {
        language: json.language ?? 'english',
        groups: json.groups,
        quotes: json.quotes.filter(q => q && typeof q.text === 'string' && q.text.trim().length > 0),
      }
    })
    .catch(err => {
      quotesPromise = null
      throw err
    })
  return quotesPromise
}

export function pickQuote(data: MonkeyQuotesFile, group: QuoteLengthGroup, excludeId?: number): MonkeyQuote {
  const indexMap: Record<Exclude<QuoteLengthGroup, 'all'>, number> = {
    short: 0,
    medium: 1,
    long: 2,
    thicc: 3,
  }
  let pool = data.quotes
  if (group !== 'all') {
    const range = data.groups[indexMap[group]]
    if (range) {
      const [min, max] = range
      const filtered = pool.filter(q => q.length >= min && q.length <= max)
      if (filtered.length > 0) pool = filtered
    }
  }
  const choices = pool.length > 1 && excludeId != null ? pool.filter(q => q.id !== excludeId) : pool
  return choices[Math.floor(Math.random() * choices.length)]
}

function randomInt(maxExclusive: number): number {
  return Math.floor(Math.random() * maxExclusive)
}

function randomNumberToken(): string {
  const roll = Math.random()
  if (roll < 0.25) return String(randomInt(10))
  if (roll < 0.65) return String(10 + randomInt(90))
  if (roll < 0.90) return String(100 + randomInt(900))
  return String(1000 + randomInt(1060))
}

function capitalizeWord(word: string): string {
  if (!word) return word
  return word.charAt(0).toUpperCase() + word.slice(1)
}

export interface GenerateWordsOptions {
  pool: readonly string[]
  count: number
  punctuation?: boolean
  numbers?: boolean
  previousLastWord?: string
  isFiniteSentence?: boolean
}

/**
 * Produces a realistic Monkeytype-style word sequence from a language word list,
 * optionally injecting punctuation marks/sentences and 1-4 digit numbers.
 */
export function generateWords({
  pool,
  count,
  punctuation = false,
  numbers = false,
  previousLastWord,
  isFiniteSentence = false,
}: GenerateWordsOptions): string[] {
  if (!pool.length || count <= 0) return []
  const out: string[] = []
  let prev = previousLastWord ?? ''
  let capitalizeNext = punctuation && !previousLastWord

  for (let i = 0; i < count; i++) {
    let token: string
    const injectNumber = numbers && i > 0 && Math.random() < 0.1
    if (injectNumber) {
      token = randomNumberToken()
    } else {
      let index = randomInt(pool.length)
      let candidate = pool[index]
      if (pool.length > 1 && candidate === prev) {
        index = (index + 1 + randomInt(pool.length - 1)) % pool.length
        candidate = pool[index]
      }
      prev = candidate
      token = candidate

      if (punctuation && !capitalizeNext && Math.random() < 0.035 && pool.length > 1 && i < count - 1) {
        const partner = pool[randomInt(pool.length)]
        if (!token.includes("'") && !partner.includes("'")) {
          token = `${token}-${partner}`
        }
      }
    }

    if (punctuation) {
      if (capitalizeNext && /^[a-z]/.test(token)) {
        token = capitalizeWord(token)
        capitalizeNext = false
      }

      const isFinalToken = isFiniteSentence && i === count - 1
      const pRoll = Math.random()
      const hasTerminal = /[.?!]$/.test(token)

      if (isFinalToken && !hasTerminal) {
        token += pRoll < 0.85 ? '.' : pRoll < 0.94 ? '?' : '!'
      } else if (!isFinalToken && i > 0) {
        if (pRoll < 0.085) {
          token += ','
        } else if (pRoll < 0.17) {
          const mark = Math.random()
          token += mark < 0.78 ? '.' : mark < 0.91 ? '?' : '!'
          capitalizeNext = true
        } else if (pRoll < 0.185 && !injectNumber) {
          token = `"${token}"`
        } else if (pRoll < 0.198 && !injectNumber) {
          token = `(${token})`
        } else if (pRoll < 0.21) {
          token += Math.random() < 0.55 ? ';' : ':'
        }
      }
    }

    out.push(token)
  }

  return out
}

export const DEFAULT_CUSTOM_TEXT =
  'The quick brown fox jumps over the lazy dog while practicing clean rhythmic keystrokes with crisp focus.'

export function parseCustomWords(text: string): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean)
  return words.length > 0 ? words : DEFAULT_CUSTOM_TEXT.split(' ')
}
