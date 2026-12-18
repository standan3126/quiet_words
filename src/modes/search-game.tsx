// The Word Search game (its own card on the launch page): the little word-search break, full
// size, as levels of its own (no little games in between). 14x14 boards with 20 listed words.
// Anything can be swiped (user, 2026-11-28, round 2); when the finger lifts, a listed word is
// highlighted in colour, any other real word of 3+ letters is a bonus word and gets a plain ring
// around it, and anything else simply disappears. The word found shows briefly above the board,
// spelled the right way round. Finding something again is never a penalty. No coins: the score
// is the Records page.
import { useEffect, useRef, useState } from 'preact/hooks'
import { loadDictionary } from '../game/dictionary'
import { sound } from '../hub'
import type { BonusFind, Progress, SearchProgress } from '../meta/progress'
import { SparkleIcon } from '../ui/icons'
import { loadBoards } from './search-boards'
import { isFinished, judge, tidySearch, type Verdict } from './search-rules'
import { BOARD_SIZE } from './search-themes'
import { Mark } from './wordsearch'
import { lineCells, type Search } from './wordsearch-gen'

interface Props {
  progress: Progress
  onProgress: (update: (p: Progress) => Progress) => void
  onHome: () => void
  onLevels: () => void
}

type Cell = [number, number]
const key = ([x, y]: Cell) => `${x},${y}`

// A bonus word's ring: a rounded outline around its letters, nothing filled in.
function Ring({ from, to }: { from: Cell; to: Cell }) {
  const [ax, ay] = [from[0] + 0.5, from[1] + 0.5]
  const length = Math.hypot(to[0] - from[0], to[1] - from[1])
  const angle = (Math.atan2(to[1] - from[1], to[0] - from[0]) * 180) / Math.PI
  const r = 0.4
  return <rect class="bonus-ring" x={-r} y={-r} width={length + 2 * r} height={2 * r} rx={r} transform={`translate(${ax} ${ay}) rotate(${angle})`} />
}

export function SearchGame(props: Props) {
  const [boards, setBoards] = useState<Search[] | null>(null)
  const [dictionary, setDictionary] = useState<Set<string> | null>(null)
  useEffect(() => {
    loadBoards().then((b) => {
      // Finds from boards that have since been remade never count towards finishing.
      props.onProgress((p) => {
        const search = tidySearch(p.search, b)
        return search === p.search ? p : { ...p, search }
      })
      setBoards(b)
    })
    loadDictionary().then(setDictionary)
  }, [])
  if (!boards) return <main class="play" aria-busy="true" />
  const n = props.progress.search.board
  if (n > boards.length) {
    return (
      <main class="play">
        <div class="end panel">
          <h2>That's every board</h2>
          <p class="soft">You've reached the end of the word searches for now. Any board can be played again from Levels.</p>
          <button class="primary-button" onClick={props.onLevels}>
            Levels
          </button>
          <button class="text-button" onClick={props.onHome}>
            Home
          </button>
        </div>
      </main>
    )
  }
  return <Board key={n} {...props} n={n} board={boards[n - 1]} dictionary={dictionary} />
}

function Board({ progress, onProgress, n, board, dictionary }: Props & { n: number; board: Search; dictionary: Set<string> | null }) {
  const saved = progress.search.played[n]
  const found = saved?.found ?? []
  const bonus = saved?.bonus ?? []
  const done = isFinished(board, found)

  // The newest finds, ahead of the next render, so quick swipes in a row never undo each other.
  const live = useRef({ found, bonus })
  if (live.current.found.length < found.length || live.current.bonus.length < bonus.length) live.current = { found, bonus }

  const grid = useRef<HTMLDivElement>(null)
  const start = useRef<Cell | null>(null)
  const [selection, setSelection] = useState<Cell[]>([])
  const [shown, setShown] = useState<{ word: string; kind: Verdict['kind']; best: boolean; id: number } | null>(null)
  const [sheet, setSheet] = useState(false)
  const [card, setCard] = useState(done) // the done card; "Keep looking" closes it
  const [newBest, setNewBest] = useState(false)

  const update = (change: (s: SearchProgress) => SearchProgress) => onProgress((p) => ({ ...p, search: change(p.search) }))

  const cellAt = (e: PointerEvent): Cell => {
    const r = grid.current!.getBoundingClientRect()
    const pad = parseFloat(getComputedStyle(grid.current!).paddingLeft)
    const x = Math.floor(((e.clientX - r.left - pad) / (r.width - 2 * pad)) * BOARD_SIZE)
    const y = Math.floor(((e.clientY - r.top - pad) / (r.height - 2 * pad)) * BOARD_SIZE)
    const clamp = (v: number) => Math.max(0, Math.min(BOARD_SIZE - 1, v))
    return [clamp(x), clamp(y)]
  }

  const onDown = (e: PointerEvent) => {
    if (card) return
    grid.current!.setPointerCapture(e.pointerId)
    start.current = cellAt(e)
    setSelection([start.current])
    sound.step(0)
  }

  const onMove = (e: PointerEvent) => {
    if (!start.current) return
    const line = lineCells(start.current, cellAt(e), BOARD_SIZE)
    if (line.length !== selection.length || key(line[line.length - 1]) !== key(selection[selection.length - 1])) {
      if (line.length > selection.length) sound.step(Math.min(line.length - 1, 13))
      setSelection(line)
    }
  }

  const onUp = () => {
    if (!start.current) return
    start.current = null
    const cells = selection
    setSelection([])
    if (cells.length < 2) return
    const { found, bonus } = live.current
    const verdict = judge(
      cells,
      board,
      found,
      bonus.map((b) => b.word),
      dictionary ?? new Set(),
    )
    if (verdict.kind === 'none') return // nothing happens
    let best = false
    if (verdict.kind === 'answer') {
      const nextFound = [...found, verdict.word]
      const finished = isFinished(board, nextFound)
      live.current = { found: nextFound, bonus }
      update((s) => ({
        ...s,
        played: { ...s.played, [n]: { found: nextFound, bonus } },
        done: finished ? { ...s.done, [n]: bonus.length } : s.done,
        stats: { ...s.stats, wordsFound: s.stats.wordsFound + 1, boardsDone: s.stats.boardsDone + (finished && !(n in s.done) ? 1 : 0) },
      }))
      if (finished) {
        setTimeout(sound.celebrate, 500)
        setTimeout(() => setCard(true), 900)
      } else sound.chime()
    } else if (verdict.kind === 'bonus') {
      const find: BonusFind = { word: verdict.word, from: cells[0], to: cells[cells.length - 1] }
      const nextBonus = [...bonus, find]
      live.current = { found, bonus: nextBonus }
      best = nextBonus.length > progress.search.stats.bestBonus
      if (best) setNewBest(true)
      update((s) => ({
        ...s,
        played: { ...s.played, [n]: { found, bonus: nextBonus } },
        done: n in s.done ? { ...s.done, [n]: Math.max(s.done[n], nextBonus.length) } : s.done,
        stats: {
          ...s.stats,
          bonusFound: s.stats.bonusFound + 1,
          bestBonus: Math.max(s.stats.bestBonus, nextBonus.length),
          bestBoard: nextBonus.length > s.stats.bestBonus ? n : s.stats.bestBoard,
          longestBonus: verdict.word.length > s.stats.longestBonus.length ? verdict.word : s.stats.longestBonus,
        },
      }))
      sound.sparkle()
    } else sound.soft()
    setShown((prev) => ({ word: verdict.word, kind: verdict.kind, best, id: (prev?.id ?? 0) + 1 }))
  }

  const next = () => update((s) => ({ ...s, board: s.board + 1 }))
  const note = shown && (shown.best ? 'bonus word · a new best!' : shown.kind === 'bonus' ? 'bonus word' : shown.kind === 'again' ? 'found already' : '')

  return (
    <main class="play search-game">
      <header class="play-header">
        <div class="play-title">
          <div>{board.theme}</div>
          <small class="soft">
            Board {n} · {board.words.filter((w) => found.includes(w.word)).length}/{board.words.length}
          </small>
        </div>
        <button class="coins bonus-chip" onClick={() => setSheet(!sheet)} aria-label={`Bonus words found: ${bonus.length}`}>
          <SparkleIcon size={16} />
          <span>{bonus.length}</span>
        </button>
      </header>

      <div class="search-flash">
        {shown && (
          <div class={`preview ${shown.kind === 'again' ? 'repeat' : shown.kind}`} key={shown.id} aria-live="polite">
            {shown.word.split('').map((ch) => (
              <span>{ch.toUpperCase()}</span>
            ))}
          </div>
        )}
        {note && (
          <div class="message" key={`m${shown!.id}`}>
            {note}
          </div>
        )}
      </div>

      <div
        class="search-grid big panel"
        ref={grid}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        role="grid"
        aria-label={`Word search: ${board.theme}`}
        style={`--size: ${BOARD_SIZE}`}
      >
        <svg class="search-marks" viewBox={`0 0 ${BOARD_SIZE} ${BOARD_SIZE}`} aria-hidden="true">
          {board.words.map((w, i) => found.includes(w.word) && <Mark cells={w.cells} class={`mark-${i % 4}`} />)}
          {bonus.map((b) => (
            <Ring from={b.from} to={b.to} />
          ))}
          {selection.length > 0 && <Mark cells={selection} class="mark-live" />}
        </svg>
        {board.rows.map((row, y) =>
          [...row].map((ch, x) => (
            <span class="search-cell" data-cell={`${x},${y}`}>
              {ch.toUpperCase()}
            </span>
          )),
        )}
      </div>

      <ul class="search-words big" aria-label="Words to find">
        {board.words.map((w) => (
          <li class={found.includes(w.word) ? 'found' : ''}>{w.word}</li>
        ))}
      </ul>

      {done && !card && (
        <button class="primary-button search-next" onClick={next}>
          Next board
        </button>
      )}

      {sheet && (
        <div class="sheet panel" role="dialog" aria-label="Bonus words">
          <h3>Bonus words</h3>
          {bonus.length ? (
            <p class="word-list">
              {bonus.map((b) => (
                <span class="word-chip">{b.word}</span>
              ))}
            </p>
          ) : (
            <p class="soft">Any other real word of 3 or more letters counts here, swiped either way. Words inside words count too.</p>
          )}
          <button class="text-button" onClick={() => setSheet(false)}>
            Close
          </button>
        </div>
      )}

      {card && (
        <div class="overlay">
          <div class="card panel" role="dialog" aria-label="Board complete">
            <p class="soft">
              {board.theme} · Board {n}
            </p>
            <h2>All found.</h2>
            <p>
              {board.words.length} words · {bonus.length} bonus {bonus.length === 1 ? 'word' : 'words'}
            </p>
            {newBest && <p class="new-best">A new best!</p>}
            <button class="primary-button" onClick={next}>
              Next board
            </button>
            <button class="text-button" onClick={() => setCard(false)}>
              Keep looking for bonus words
            </button>
          </div>
        </div>
      )}
    </main>
  )
}
