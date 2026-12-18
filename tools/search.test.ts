import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { isFinished, judge, tidySearch } from '../src/modes/search-rules.ts'
import { BOARD_COUNT, BOARD_SIZE, BOARD_WORDS, SEARCH_THEMES, themeFor } from '../src/modes/search-themes.ts'
import { isVaried, makeBoard, makeSearch, toSearch, type Search } from '../src/modes/wordsearch-gen.ts'
import { rudeSpots } from './make-boards.ts'

const dictionary = new Set(readFileSync('public/words.txt', 'utf8').split('\n').filter(Boolean))
const lines = (f: string) => readFileSync(f, 'utf8').split('\n').map((l) => l.trim().toLowerCase()).filter((l) => l && !l.startsWith('#'))
const kept = new Set([...lines('data/blocklist.txt'), ...lines('data/raw/profanity_en.txt')])

// A small hand-made board:
//   row 0  T A L L E R q    TALL is listed; TALLER runs along it (a bonus word too)
//   rows 1-5, column 0: R O B I N, listed, read down
//   row 5  N O S E q q q    NOSE crosses ROBIN's N
//   row 6  H T R A E q q    EARTH, written backwards
const board: Search = {
  theme: 'Test',
  rows: ['tallerq', 'rqqqqqq', 'oqqqqqq', 'bqqqqqq', 'iqqqqqq', 'noseqqq', 'htraeqq'],
  words: [
    { word: 'tall', cells: [[0, 0], [1, 0], [2, 0], [3, 0]] },
    { word: 'robin', cells: [[0, 1], [0, 2], [0, 3], [0, 4], [0, 5]] },
  ],
}
const row = (y: number, x0: number, x1: number): [number, number][] =>
  Array.from({ length: Math.abs(x1 - x0) + 1 }, (_, i) => [x0 + Math.sign(x1 - x0) * i, y])
const col = (x: number, y0: number, y1: number): [number, number][] =>
  Array.from({ length: Math.abs(y1 - y0) + 1 }, (_, i) => [x, y0 + Math.sign(y1 - y0) * i])

describe('judging a swipe', () => {
  it('finds a listed word either way round, and again without penalty', () => {
    expect(judge(row(0, 0, 3), board, [], [], dictionary)).toEqual({ kind: 'answer', word: 'tall' })
    expect(judge(col(0, 5, 1), board, [], [], dictionary)).toEqual({ kind: 'answer', word: 'robin' })
    expect(judge(row(0, 0, 3), board, ['tall'], [], dictionary)).toEqual({ kind: 'again', word: 'tall' })
  })

  it('counts words inside or along listed words as bonus words', () => {
    expect(judge(row(0, 0, 5), board, [], [], dictionary)).toEqual({ kind: 'bonus', word: 'taller' }) // TALL + ER
    expect(judge(col(0, 1, 3), board, [], [], dictionary)).toEqual({ kind: 'bonus', word: 'rob' }) // inside ROBIN
    expect(judge(row(5, 0, 3), board, [], [], dictionary)).toEqual({ kind: 'bonus', word: 'nose' })
    expect(judge(row(5, 0, 3), board, [], ['nose'], dictionary)).toEqual({ kind: 'again', word: 'nose' })
  })

  it('reads a backwards bonus word the right way round', () => {
    expect(judge(row(6, 0, 4), board, [], [], dictionary)).toEqual({ kind: 'bonus', word: 'earth' })
    expect(judge(row(6, 4, 0), board, [], [], dictionary)).toEqual({ kind: 'bonus', word: 'earth' })
  })

  it('does nothing for non-words and two letters', () => {
    expect(judge(row(1, 1, 4), board, [], [], dictionary).kind).toBe('none')
    expect(judge(row(0, 0, 1), board, [], [], dictionary).kind).toBe('none')
  })

  it('knows everyday three-letter words', () => {
    for (const w of ['lot', 'off', 'for', 'two', 'low']) expect(dictionary.has(w), w).toBe(true)
  })
})

describe('Word Search boards', () => {
  it('leaves the little word-search breaks exactly as they were', () => {
    expect(makeSearch(24, 2).rows).toEqual(['yecacrtd', 'onelekne', 'rkotoenm', 'cesehvts', 'havlpuee', 'ilyolidr', 'ddaisyrt', 'wipvntin'])
    expect(makeSearch(600, 7).rows).toEqual(['tkcodhcm', 'erifpmac', 'kedaoind', 'nhoeclot', 'aiaoiner', 'lrcaynot', 'bordtldo', 'atkayake'])
  })

  const boards = JSON.parse(readFileSync('public/search/boards.json', 'utf8')).map(toSearch)

  it('has every board, with all 20 words placed in every direction', () => {
    expect(boards).toHaveLength(BOARD_COUNT)
    boards.forEach((b: Search, i: number) => {
      expect(b.theme).toBe(themeFor(i + 1).name)
      expect(b.rows).toHaveLength(BOARD_SIZE)
      b.rows.forEach((r) => expect(r).toMatch(/^[a-z]{14}$/))
      expect(b.words, `board ${i + 1}`).toHaveLength(BOARD_WORDS)
      expect(isVaried(b.words), `board ${i + 1}`).toBe(true)
      for (const w of b.words) {
        expect(w.cells.map(([x, y]) => b.rows[y][x]).join('')).toBe(w.word)
        expect(themeFor(i + 1).words).toContain(w.word)
      }
    })
  })

  it('never spells anything rude by chance', () => {
    boards.forEach((b: Search, i: number) => expect(rudeSpots(b), `board ${i + 1}`).toEqual([]))
  })

  it('makes the same boards every time', () => {
    expect(makeBoard(3, themeFor(3), BOARD_SIZE, BOARD_WORDS)).toEqual(makeBoard(3, themeFor(3), BOARD_SIZE, BOARD_WORDS))
  })

  it('only lists real, kind words that fit the board', () => {
    for (const t of SEARCH_THEMES) {
      expect(new Set(t.words).size, t.name).toBe(t.words.length)
      expect(t.words.length, t.name).toBeGreaterThanOrEqual(BOARD_WORDS + 10)
      for (const w of t.words) {
        expect(dictionary.has(w), `${t.name}: ${w}`).toBe(true)
        expect(kept.has(w), `${t.name}: ${w}`).toBe(false)
        expect(w.length).toBeLessThanOrEqual(BOARD_SIZE - 2)
      }
    }
  })
})

describe('finishing a board', () => {
  const saved = JSON.parse(readFileSync('public/search/boards.json', 'utf8'))
  const boards: Search[] = saved.map(toSearch)
  const b1 = boards[0]
  const listed = b1.words.map((w) => w.word)

  it('needs every listed word; bonus and old words never count', () => {
    expect(isFinished(b1, listed.slice(0, 19))).toBe(false)
    expect(isFinished(b1, [...listed.slice(0, 19), 'zzz', 'earth'])).toBe(false)
    expect(isFinished(b1, listed)).toBe(true)
  })

  it('tidies finds left over from a remade board', () => {
    const old = ['oldword', 'another', ...listed.slice(0, 12), listed[0]] // 15 entries, 12 real
    const search = { board: 1, played: { 1: { found: old, bonus: [{ word: 'nope', from: [0, 0] as [number, number], to: [3, 0] as [number, number] }] } }, done: { 1: 0 } }
    const tidy = tidySearch(search, boards)
    expect(tidy.played[1].found).toEqual(listed.slice(0, 12))
    expect(tidy.played[1].bonus).toEqual([])
    expect(tidy.done).toEqual({})
    // A clean save is left exactly as it is.
    expect(tidySearch(tidy, boards)).toBe(tidy)
  })
})
