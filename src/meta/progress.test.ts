import { describe, expect, it } from 'vitest'
import { defaultProgress, fromSaved, withBests } from './progress'

describe('high scores', () => {
  it('keeps the most bonus words in one level and the longest bonus word', () => {
    let s = defaultProgress.stats
    s = withBests(s, ['tea', 'eat'], 4)
    expect([s.bestBonus, s.bestBonusLevel, s.longestBonus]).toEqual([2, 4, 'tea'])
    s = withBests(s, ['garden'], 5) // fewer words, longer word
    expect([s.bestBonus, s.bestBonusLevel, s.longestBonus]).toEqual([2, 4, 'garden'])
    s = withBests(s, ['ant', 'tan', 'nat'], 6)
    expect([s.bestBonus, s.bestBonusLevel]).toEqual([3, 6])
  })

  it('gives old saves empty high scores and an empty Word Search', () => {
    const p = fromSaved({ level: 40, stats: { levelsDone: 39, wordsFound: 300, bonusFound: 20, skipped: 1 } as never })
    expect(p.stats).toMatchObject({ levelsDone: 39, bestBonus: 0, longestBonus: '' })
    expect(p.search).toMatchObject({ board: 1, played: {}, done: {} })
  })
})
