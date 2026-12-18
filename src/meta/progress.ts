import type { LevelProgress } from '../game/level-state'
import type { Break, BreakKind } from './breaks'
import { load, save } from './storage'

// Playing a finished place's levels again, picked from its postcard. Kept apart from the
// journey so it never moves the player's place in it.
export interface Revisit {
  packId: number
  level: number
  current: LevelProgress | null
}

// A bonus word on a Word Search board, and where it was circled (its first and last letter).
export interface BonusFind {
  word: string
  from: [number, number]
  to: [number, number]
}

// The Word Search game (its own card). No coins (user, 2026-11-28): its score is the Records page.
export interface SearchProgress {
  board: number // the board being played (or next to play)
  played: Record<number, { found: string[]; bonus: BonusFind[] }> // every board started, so switching loses nothing
  done: Record<number, number> // finished boards and how many bonus words each had
  stats: {
    boardsDone: number
    wordsFound: number
    bonusFound: number
    bestBonus: number // most bonus words in one board: the high score
    bestBoard: number // which board that was
    longestBonus: string
  }
}

export const defaultSearch: SearchProgress = {
  board: 1,
  played: {},
  done: {},
  stats: { boardsDone: 0, wordsFound: 0, bonusFound: 0, bestBonus: 0, bestBoard: 0, longestBonus: '' },
}

export interface Progress {
  level: number // the level being played (or next to play)
  coins: number
  current: LevelProgress | null // saved mid-level state, so closing the app loses nothing
  pendingBreak: Break | null
  breakNext: Partial<Record<BreakKind, number>> // how far through each break's questions, so none repeat until all are seen
  revisit: Revisit | null
  // bestBonus / bestBonusLevel / longestBonus: the journey's high scores, kept since 2026-11-28
  // (earlier levels weren't counted one by one, so they start from then).
  stats: { levelsDone: number; wordsFound: number; bonusFound: number; skipped: number; bestBonus: number; bestBonusLevel: number; longestBonus: string }
  search: SearchProgress
}

export type Stats = Progress['stats']

export function addStats(stats: Stats, delta: Partial<Stats>): Stats {
  return {
    ...stats,
    levelsDone: stats.levelsDone + (delta.levelsDone ?? 0),
    wordsFound: stats.wordsFound + (delta.wordsFound ?? 0),
    bonusFound: stats.bonusFound + (delta.bonusFound ?? 0),
    skipped: stats.skipped + (delta.skipped ?? 0),
  }
}

export const STARTING_COINS = 50
export const COINS_PER_BONUS = 2
export const COINS_PER_LEVEL = 5
export const COINS_QUIZ_RIGHT = 3
export const COINS_QUIZ_TRY = 1 // a wrong answer still earns something
export const COINS_SEARCH_WORD = 1
export const COINS_SEARCH_DONE = 5

export const defaultProgress: Progress = {
  level: 1,
  coins: STARTING_COINS,
  current: null,
  pendingBreak: null,
  breakNext: {},
  revisit: null,
  stats: { levelsDone: 0, wordsFound: 0, bonusFound: 0, skipped: 0, bestBonus: 0, bestBonusLevel: 0, longestBonus: '' },
  search: defaultSearch,
}

const KEY = 'progress'

export const loadProgress = async (): Promise<Progress> => fromSaved(await load(KEY, {}))

// A saved progress (or one from a transfer code) with anything missing filled in.
export function fromSaved(stored: Partial<Progress> & { quizNext?: number; daily?: unknown; flowers?: unknown }): Progress {
  // The daily puzzle and its pressed flowers were removed on 2026-10-28.
  // Before there were many kinds of break, one grammar-and-spelling quiz kept a single place.
  const { quizNext, daily: _daily, flowers: _flowers, ...rest } = stored
  const breakNext = rest.breakNext ?? (quizNext ? { grammar: quizNext } : {})
  const pendingBreak = rest.pendingBreak && (rest.pendingBreak.kind as string) === 'quiz' ? { ...rest.pendingBreak, kind: 'grammar' as const } : rest.pendingBreak
  const search = { ...defaultSearch, ...rest.search, stats: { ...defaultSearch.stats, ...rest.search?.stats } }
  // The first test boards (2026-11-28) saved bonus words without where they were; drop those.
  search.played = Object.fromEntries(
    Object.entries(search.played).map(([n, b]) => [n, { found: b.found, bonus: b.bonus.filter((f) => typeof f === 'object' && f.from) }]),
  )
  return { ...defaultProgress, ...rest, breakNext, pendingBreak: pendingBreak ?? null, stats: { ...defaultProgress.stats, ...rest.stats }, search }
}

export const saveProgress = (progress: Progress) => save(KEY, progress)

// The journey's high scores after a level's bonus words change: the most bonus words found in
// one level, and the longest bonus word.
export function withBests(stats: Stats, bonus: string[], levelId: number): Stats {
  const longest = bonus.reduce((a, w) => (w.length > a.length ? w : a), stats.longestBonus)
  const best = bonus.length > stats.bestBonus
  return { ...stats, bestBonus: best ? bonus.length : stats.bestBonus, bestBonusLevel: best ? levelId : stats.bestBonusLevel, longestBonus: longest }
}
