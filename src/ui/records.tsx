// Records: high scores and totals for both games. Quiet Words always counted the totals
// (progress.stats) but never showed them; the high scores (most bonus words in one level or
// board, longest bonus word) are kept since 2026-11-28. Home (top left) comes from the frame.
import type { Progress } from '../meta/progress'

const Row = ({ label, value }: { label: string; value: string | number }) => (
  <div class="record-row">
    <span>{label}</span>
    <strong>{value}</strong>
  </div>
)

export function Records({ progress }: { progress: Progress }) {
  const j = progress.stats
  const s = progress.search.stats
  return (
    <main class="screen records">
      <header class="screen-header">
        <h2>Records</h2>
      </header>

      <section class="panel">
        <h3>Journey</h3>
        <p class="record-high">
          <span>High score</span>
          <strong>{j.bestBonus ? j.bestBonus : '–'}</strong>
          <small class="soft">{j.bestBonus ? `bonus words in one level (level ${j.bestBonusLevel})` : 'most bonus words in one level'}</small>
        </p>
        <Row label="Longest bonus word" value={j.longestBonus || '–'} />
        <Row label="Bonus words found" value={j.bonusFound} />
        <Row label="Words found" value={j.wordsFound} />
        <Row label="Levels finished" value={j.levelsDone} />
        <Row label="Level reached" value={progress.level} />
      </section>

      <section class="panel">
        <h3>Word Search</h3>
        <p class="record-high">
          <span>High score</span>
          <strong>{s.bestBonus ? s.bestBonus : '–'}</strong>
          <small class="soft">{s.bestBonus ? `bonus words in one board (board ${s.bestBoard})` : 'most bonus words in one board'}</small>
        </p>
        <Row label="Longest bonus word" value={s.longestBonus || '–'} />
        <Row label="Bonus words found" value={s.bonusFound} />
        <Row label="Words found" value={s.wordsFound} />
        <Row label="Boards finished" value={s.boardsDone} />
      </section>

      <p class="soft note">High scores count from November 2026; the totals go back to the start.</p>
    </main>
  )
}
