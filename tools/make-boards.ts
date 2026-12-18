// Makes the Word Search game's boards once, into public/search/boards.json:
//   npm run boards
// Board n uses theme n (taking turns through SEARCH_THEMES) and is seeded by n, so running it
// again gives the same boards. Once the boards are on the phones, never change an existing one
// (people may be part way through it): add new boards at the end instead.
//
// Nothing rude may show up by chance: after the words are placed, any line of letters, either
// way round, that spells a word from the profanity list gets its filler letters drawn again.
// (A rude word lying wholly inside a listed word, like "ass" in "grass", is just that word.)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { BOARD_COUNT, BOARD_SIZE, BOARD_WORDS, themeFor } from '../src/modes/search-themes.ts'
import { isVaried, makeBoard, type SavedBoard, type Search } from '../src/modes/wordsearch-gen.ts'

const ROOT = join(import.meta.dirname, '..')
const FILLER = 'eeeeaaaoooiiinnnsssrrrtttlllddhhcumwfgypbvk'

export const RUDE = new Set(
  readFileSync(join(ROOT, 'data/raw/profanity_en.txt'), 'utf8')
    .split(/\r?\n/)
    .map((l) => l.trim().toLowerCase())
    .filter((l) => /^[a-z]{3,}$/.test(l)),
)

type Cell = [number, number]
const STEPS: Cell[] = [[1, 0], [0, 1], [1, 1], [1, -1]]

// Every place a rude word can be read on the board (either way round) that isn't simply part of
// one listed word.
export function rudeSpots(board: Search): Cell[][] {
  const size = board.rows.length
  const inWord = board.words.map((w) => new Set(w.cells.map(([x, y]) => `${x},${y}`)))
  const spots: Cell[][] = []
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++)
      for (const [dx, dy] of STEPS) {
        const cells: Cell[] = []
        for (let i = 0; ; i++) {
          const cx = x + dx * i
          const cy = y + dy * i
          if (cx < 0 || cy < 0 || cx >= size || cy >= size) break
          cells.push([cx, cy])
          if (cells.length < 3) continue
          const text = cells.map(([a, b]) => board.rows[b][a]).join('')
          const back = [...text].reverse().join('')
          if (!RUDE.has(text) && !RUDE.has(back)) continue
          if (inWord.some((set) => cells.every(([a, b]) => set.has(`${a},${b}`)))) continue
          spots.push([...cells])
        }
      }
  return spots
}

// A small seeded generator for drawing filler again.
function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), a | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function cleanBoard(n: number): Search {
  for (let variant = 0; variant < 20; variant++) {
    const board = makeBoard(n + variant * 100_000, themeFor(n), BOARD_SIZE, BOARD_WORDS)
    if (board.words.length !== BOARD_WORDS || !isVaried(board.words)) continue
    const placed = new Set(board.words.flatMap((w) => w.cells.map(([x, y]) => `${x},${y}`)))
    const r = rng(n * 31 + variant)
    for (let tries = 0; tries < 200; tries++) {
      const spots = rudeSpots(board)
      if (!spots.length) return { ...board, theme: themeFor(n).name }
      // Only filler letters can change; if a spot has none, try another layout.
      const loose = spots.flat().filter(([x, y]) => !placed.has(`${x},${y}`))
      if (!loose.length) break
      const rows = board.rows.map((row) => [...row])
      for (const [x, y] of loose) rows[y][x] = FILLER[Math.floor(r() * FILLER.length)]
      board.rows = rows.map((row) => row.join(''))
    }
  }
  throw new Error(`board ${n}: no clean layout found`)
}

// Saved small: each word as [word, x, y, dx, dy] (SavedBoard); the game works out its cells.
if (process.argv[1]?.endsWith('make-boards.ts')) {
  const boards: SavedBoard[] = []
  for (let n = 1; n <= BOARD_COUNT; n++) {
    const b = cleanBoard(n)
    boards.push({
      theme: b.theme,
      rows: b.rows,
      words: b.words.map(({ word, cells: [a, b2] }) => [word, a[0], a[1], b2[0] - a[0], b2[1] - a[1]]),
    })
  }
  mkdirSync(join(ROOT, 'public/search'), { recursive: true })
  writeFileSync(join(ROOT, 'public/search/boards.json'), JSON.stringify(boards))
  console.log(`${boards.length} boards written to public/search/boards.json`)
}
