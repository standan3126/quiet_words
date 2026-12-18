import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { maxBlue, open, seed } from './helpers'

// Board 1 as the game will show it (public/search/boards.json, made by `npm run boards`).
type Saved = { theme: string; rows: string[]; words: [string, number, number, number, number][] }
const board1: Saved = JSON.parse(readFileSync('public/search/boards.json', 'utf8'))[0]
const words = board1.words.map(([word, x, y, dx, dy]) => ({ word, from: [x, y] as const, to: [x + dx * (word.length - 1), y + dy * (word.length - 1)] as const }))

async function swipe(page: Page, from: readonly [number, number], to: readonly [number, number]) {
  const box = (await page.locator('.search-grid').boundingBox())!
  const pad = 4
  const cell = (box.width - 2 * pad) / 14
  const at = ([x, y]: readonly [number, number]) => ({ x: box.x + pad + cell * (x + 0.5), y: box.y + pad + cell * (y + 0.5) })
  const a = at(from)
  const b = at(to)
  await page.mouse.move(a.x, a.y)
  await page.mouse.down()
  await page.mouse.move(b.x, b.y, { steps: 8 })
  await page.mouse.up()
}

// A real word on board 1 that isn't listed: the first one found reading across row by row.
function aBonusWord(dictionary: Set<string>) {
  const listed = new Set(words.map((w) => w.word))
  for (let y = 0; y < 14; y++)
    for (let x = 0; x < 12; x++)
      for (let len = 3; x + len <= 14; len++) {
        const w = board1.rows[y].slice(x, x + len)
        if (dictionary.has(w) && !listed.has(w)) return { word: w, from: [x, y] as const, to: [x + len - 1, y] as const }
      }
  throw new Error('no bonus word on board 1')
}

test('Word Search is its own card: listed words, bonus words in a ring, nothing for a non-word, records', async ({ page }) => {
  await open(page)
  await page.getByRole('radio', { name: /Word Search/ }).click()
  await expect(page.getByRole('radio', { name: /Word Search/ })).toHaveAttribute('aria-checked', 'true')
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(page.locator('.play-title')).toContainText(board1.theme)

  // A listed word, swiped backwards: highlighted and crossed off.
  await swipe(page, words[0].to, words[0].from)
  await expect(page.locator('.search-words li.found')).toHaveText([words[0].word])
  await expect(page.locator('.search-marks line.mark-0')).toHaveCount(1)

  // Nonsense does nothing.
  await swipe(page, [0, 0], [1, 1])
  await expect(page.locator('.search-flash .preview span')).toHaveText([...words[0].word.toUpperCase()])

  // A bonus word gets a ring and counts.
  const dictionary = new Set(readFileSync('public/words.txt', 'utf8').split('\n'))
  const bonus = aBonusWord(dictionary)
  await swipe(page, bonus.from, bonus.to)
  await expect(page.locator('.bonus-ring')).toHaveCount(1)
  await expect(page.locator('.bonus-chip')).toHaveText('1')
  await expect(page.locator('.search-flash .message')).toHaveText('bonus word · a new best!')
  // Again: no penalty, no second ring.
  await swipe(page, bonus.to, bonus.from)
  await expect(page.locator('.bonus-ring')).toHaveCount(1)
  await expect(page.locator('.search-flash .message')).toHaveText('found already')

  // The card is remembered, and Records show the high score.
  await page.locator('.hub-corner', { hasText: 'Home' }).click()
  await open(page)
  await expect(page.getByRole('radio', { name: /Word Search/ })).toHaveAttribute('aria-checked', 'true')
  await page.getByRole('button', { name: 'Records ›' }).click()
  const search = page.locator('.records section', { hasText: 'Word Search' })
  await expect(search.locator('.record-high strong')).toHaveText('1')
  await expect(search.locator('.record-row', { hasText: /^Words found/ })).toContainText('1')
})

test('finishing a board: done card, keep looking, next board; Levels lists every board', async ({ page }) => {
  await open(page)
  await page.getByRole('radio', { name: /Word Search/ }).click()
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  for (const w of words) await swipe(page, w.from, w.to)
  await expect(page.getByRole('dialog', { name: 'Board complete' })).toBeVisible()
  await page.getByRole('button', { name: 'Keep looking for bonus words' }).click()
  await page.getByRole('button', { name: 'Next board' }).click()
  await expect(page.locator('.play-title')).toContainText('Board 2')
  await page.locator('.hub-corner', { hasText: 'Home' }).click()
  await page.getByRole('button', { name: 'Levels', exact: true }).click()
  await expect(page.locator('.board-pick')).toHaveCount(300)
  await expect(page.locator('.board-pick').first()).toContainText('✓ 0 bonus')
})

test('a board finishes only when every listed word is found, even with old finds in the save', async ({ page }) => {
  // Like the first test boards: board 1 was remade, and the save still holds 8 words from the old one.
  const old = ['robin', 'wren', 'finch', 'heron', 'egret', 'swan', 'crow', 'lark'].filter((w) => !words.some((x) => x.word === w))
  await seed(page, { progress: { level: 1, coins: 50, current: null, pendingBreak: null, breakNext: {}, revisit: null, search: { board: 1, played: { 1: { found: old, bonus: [] } }, done: { 1: 0 } } } })
  await page.evaluate(() => localStorage.setItem('quiet-words:card', JSON.stringify('search')))
  await open(page)
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(page.locator('.play-title small')).toHaveText('Board 1 · 0/20')
  for (const w of words.slice(0, 19)) await swipe(page, w.from, w.to)
  await page.waitForTimeout(1200)
  await expect(page.locator('.play-title small')).toHaveText('Board 1 · 19/20')
  await expect(page.getByRole('dialog', { name: 'Board complete' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Next board' })).toHaveCount(0)
  await swipe(page, words[19].from, words[19].to)
  await expect(page.getByRole('dialog', { name: 'Board complete' })).toBeVisible()
})

test('a journey level keeps its high score for Records', async ({ page }) => {
  await seed(page, {
    progress: { level: 5, coins: 50, current: null, pendingBreak: null, breakNext: {}, revisit: null, stats: { levelsDone: 4, wordsFound: 30, bonusFound: 7, skipped: 0, bestBonus: 3, bestBonusLevel: 2, longestBonus: 'garden' } },
  })
  await page.getByRole('button', { name: 'Records ›' }).click()
  const journey = page.locator('.records section', { hasText: 'Journey' })
  await expect(journey.locator('.record-high')).toContainText('3')
  await expect(journey.locator('.record-high')).toContainText('level 2')
  await expect(journey.locator('.record-row', { hasText: 'Longest bonus word' })).toContainText('garden')
})

test('Word Search at night has no blue light', async ({ page }) => {
  await open(page)
  await page.evaluate(() => localStorage.setItem('quiet-words:my-settings', JSON.stringify({ light: 'night' })))
  await open(page)
  await page.getByRole('radio', { name: /Word Search/ }).click()
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await swipe(page, words[0].from, words[0].to)
  await swipe(page, aBonusWord(new Set(readFileSync('public/words.txt', 'utf8').split('\n'))).from, aBonusWord(new Set(readFileSync('public/words.txt', 'utf8').split('\n'))).to)
  await expect(page.locator('.bonus-ring')).toHaveCount(1)
  expect(await maxBlue(page)).toBeLessThanOrEqual(8)
})
