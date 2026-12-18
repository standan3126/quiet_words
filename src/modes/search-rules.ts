// What a swipe on a Word Search board means (user, 2026-11-28, round 2). Anything can be
// swiped, words inside words too. When the finger lifts:
//   - a listed word → it's highlighted in colour;
//   - any other real word of 3+ letters → a bonus word, circled with a plain ring;
//   - anything else → nothing happens.
// Finding something again is never a penalty: it just shows the word again.
import { lineCells, type Search } from './wordsearch-gen.ts'

export const MIN_BONUS = 3

export type Verdict =
  | { kind: 'answer'; word: string } // a listed word, found now
  | { kind: 'bonus'; word: string } // another real word, found now
  | { kind: 'again'; word: string } // a listed or bonus word found before
  | { kind: 'none'; word: string } // not a word; the letters as swiped

export function judge(
  cells: [number, number][],
  board: Search,
  found: string[],
  bonus: string[],
  dictionary: { has: (word: string) => boolean },
): Verdict {
  const text = cells.map(([x, y]) => board.rows[y][x]).join('')
  const back = [...text].reverse().join('')
  if (cells.length < 2) return { kind: 'none', word: text }

  // A listed word, either way round.
  const listed = board.words.find((w) => w.word === text || w.word === back)
  if (listed) return found.includes(listed.word) ? { kind: 'again', word: listed.word } : { kind: 'answer', word: listed.word }

  // A dictionary word, read the way it was swiped if that's a word, otherwise the other way.
  const word = dictionary.has(text) ? text : dictionary.has(back) ? back : null
  if (!word || word.length < MIN_BONUS) return { kind: 'none', word: text }
  return bonus.includes(word) ? { kind: 'again', word } : { kind: 'bonus', word }
}

// A board counts as finished only when every listed word on it is found; bonus words never count.
export const isFinished = (board: Search, found: string[]) => board.words.every((w) => found.includes(w.word))

// Saves can hold finds from boards that have since been remade (the first test boards,
// 2026-11-28): keep only listed words that are on the board now, and bonus words whose letters
// are still where they were found. A board marked finished that no longer is goes back to started.
type Cell = [number, number]
interface Saved {
  played: Record<number, { found: string[]; bonus: { word: string; from: Cell; to: Cell }[] }>
  done: Record<number, number>
}
export function tidySearch<S extends Saved>(search: S, boards: Search[]): S {
  let changed = false
  const played: Saved['played'] = {}
  const done = { ...search.done }
  for (const [key, saved] of Object.entries(search.played)) {
    const n = Number(key)
    const board = boards[n - 1]
    if (!board) continue
    const listed = new Set(board.words.map((w) => w.word))
    const found = [...new Set(saved.found.filter((w) => listed.has(w)))]
    const bonus = saved.bonus.filter((b) => {
      const cells = lineCells(b.from, b.to, board.rows.length)
      const text = cells.map(([x, y]) => board.rows[y]?.[x] ?? '').join('')
      return text === b.word || [...text].reverse().join('') === b.word
    })
    if (found.length !== saved.found.length || bonus.length !== saved.bonus.length) changed = true
    played[n] = { found, bonus }
    if (n in done && !isFinished(board, found)) {
      delete done[n]
      changed = true
    }
  }
  return changed ? { ...search, played, done } : search
}
