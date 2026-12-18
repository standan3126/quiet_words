// The Word Search game's dictionary (public/words.txt, made by `npm run lexicon` from the same
// ENABLE list as the wheel's bonus words, 4 to 14 letters). Fetched once, the first time a
// board opens; GameHub's offline helper keeps it after that.
let loading: Promise<Set<string>> | undefined

export function loadDictionary(): Promise<Set<string>> {
  loading ??= fetch(`${import.meta.env.BASE_URL}words.txt`)
    .then((r) => (r.ok ? r.text() : ''))
    .then((text) => new Set(text.split('\n').filter(Boolean)))
    .catch(() => {
      loading = undefined // try again next time
      return new Set<string>()
    })
  return loading
}
