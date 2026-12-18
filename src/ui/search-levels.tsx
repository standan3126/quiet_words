// The Word Search game's Levels: every board, numbered, any of them can be played. A finished
// board shows a tick and its bonus words. Opens scrolled to the board being played. Home (top
// left) comes from the toolbox frame.
import { useEffect, useRef } from 'preact/hooks'
import type { Progress } from '../meta/progress'
import { BOARD_COUNT, themeFor } from '../modes/search-themes'

export function SearchLevels({ progress, onPick }: { progress: Progress; onPick: (board: number) => void }) {
  const { done, board, played } = progress.search
  const current = useRef<HTMLButtonElement>(null)
  useEffect(() => current.current?.scrollIntoView({ block: 'center' }), [])
  const finished = Object.keys(done).length
  return (
    <main class="screen search-levels">
      <header class="screen-header">
        <h2>Word Search boards</h2>
      </header>
      <p class="soft note">
        {finished} of {BOARD_COUNT} finished · tap any board to play it
      </p>
      <div class="board-list">
        {Array.from({ length: BOARD_COUNT }, (_, i) => i + 1).map((n) => (
          <button
            ref={n === board ? current : undefined}
            class={`board-pick panel${n === board ? ' current' : ''}${n in done ? ' finished' : ''}`}
            onClick={() => onPick(n)}
            aria-label={`Board ${n}, ${themeFor(n).name}${n in done ? `, finished with ${done[n]} bonus words` : ''}`}
          >
            <strong>{n}</strong>
            <span class="soft">{themeFor(n).name}</span>
            <small class="soft">{n in done ? `✓ ${done[n]} bonus` : n in played ? 'started' : ' '}</small>
          </button>
        ))}
      </div>
    </main>
  )
}
