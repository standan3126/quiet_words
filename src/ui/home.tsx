// The launch page, laid out like every GameHub game's (the toolbox's .hub-launch): the name at
// the top, a card for each game in the middle (like Sort It and Quiet Numbers), Play and Levels
// pinned at the bottom. Tap a card to choose it; Play and Levels follow the chosen one. Hub (top
// left) and the Settings gear (top right) come from the toolbox frame.
export type Card = 'journey' | 'search'

interface Props {
  ready: boolean
  card: Card
  level: number
  board: number
  revisiting: string | null // a place being played again from its postcard
  onCard: (card: Card) => void
  onPlay: () => void
  onLevels: () => void
  onRecords: () => void
}

export function Home({ ready, card, level, board, revisiting, onCard, onPlay, onLevels, onRecords }: Props) {
  const where = revisiting ? `Visiting ${revisiting} again` : `Level ${level}`
  const cards: { id: Card; name: string; status: string; about: string }[] = [
    { id: 'journey', name: 'Journey', status: where, about: 'Swipe letters on the wheel to fill a little crossword, on a journey through quiet places.' },
    { id: 'search', name: 'Word Search', status: `Board ${board}`, about: 'Find the hidden words, and any other real words you spot for bonus words.' },
  ]
  // Any Word Search board can be played, so its Levels shows from the start.
  const hasLevels = card === 'search' || level > 1
  return (
    <main class="hub-launch home">
      <header class="hub-launch-head home-title">
        <h1>Quiet Words</h1>
        <p>a calm place to find words</p>
      </header>
      <div class="home-middle">
        <div class="game-cards" role="radiogroup" aria-label="Which game">
          {cards.map((c) => (
            <button type="button" class="game-card" role="radio" aria-checked={c.id === card} onClick={() => onCard(c.id)}>
              <span class="game-head">
                <span class="game-name">{c.name}</span>
                <span class={`game-status${c.id === 'journey' ? ' home-where' : ''}`}>{c.status}</span>
              </span>
              {c.id === card && <span class="game-about">{c.about}</span>}
            </button>
          ))}
        </div>
        <button type="button" class="text-button records-link" onClick={onRecords}>
          Records ›
        </button>
      </div>
      <div class="hub-launch-actions">
        <button class="hub-play" disabled={!ready} onClick={onPlay}>
          Play
        </button>
        {/* Hidden, not removed, until there's something behind you, so Play never moves. */}
        <button class="hub-levels" hidden={!hasLevels} onClick={onLevels}>
          Levels
        </button>
      </div>
    </main>
  )
}
