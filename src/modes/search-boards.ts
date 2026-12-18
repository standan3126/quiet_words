// The Word Search boards, made once by `npm run boards` (tools/make-boards.ts) and fetched the
// first time the game opens. Each word is saved as [word, x, y, dx, dy]; here it gets its cells.
import { toSearch, type SavedBoard, type Search } from './wordsearch-gen'

let loading: Promise<Search[]> | undefined

export function loadBoards(): Promise<Search[]> {
  loading ??= fetch(`${import.meta.env.BASE_URL}search/boards.json`)
    .then((r) => r.json() as Promise<SavedBoard[]>)
    .then((boards) => boards.map(toSearch))
    .catch(() => {
      loading = undefined
      return []
    })
  return loading
}
