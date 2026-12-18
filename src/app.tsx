import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { loadIndex, loadLevel } from './game/levels'
import { bridge, frame, panel, settings as panelSettings, store } from './hub'
import { addToAlbum, createAlbum, deleteAlbum, loadAlbums, removeFromAlbum, renameAlbum, type Album } from './meta/albums'
import { defaultProgress, fromSaved, loadProgress, saveProgress, type Progress } from './meta/progress'
import type { Settings } from './meta/settings'
import { Journey } from './modes/journey'
import { SearchGame } from './modes/search-game'
import { pickScene } from './theme/scenery'
import { AlbumsScreen, type AlbumActions } from './ui/albums'
import { Home, type Card } from './ui/home'
import { Postcards } from './ui/postcards'
import { Records } from './ui/records'
import { SceneBackdrop } from './ui/scene-backdrop'
import { SearchLevels } from './ui/search-levels'

// home is the launch page (Hub top left); the others are play pages (Home top left). Settings is
// GameHub's shared panel, opened by the gear on every page (hub.ts).
export type Screen = 'home' | 'play' | 'levels' | 'albums' | 'search' | 'search-levels' | 'records'

const snapshot = (): Settings => ({ ...panelSettings() })

export function App() {
  const [settings, setSettings] = useState<Settings>(snapshot)
  const [progress, setProgress] = useState<Progress>(defaultProgress)
  const [ready, setReady] = useState(false)
  const [screen, setScreen] = useState<Screen>('home')
  const [place, setPlace] = useState<{ journey: string; packId: number; name: string }>({ journey: 'Meadow', packId: 1, name: 'Clover Hill' })
  const [albums, setAlbums] = useState<Album[]>([])
  // Which card is chosen on the launch page (not a setting, so not in the Settings panel).
  const [card, setCardState] = useState<Card>(() => (store.get<string>('card', 'journey') === 'search' ? 'search' : 'journey'))
  const setCard = (c: Card) => {
    setCardState(c)
    store.set('card', c)
  }

  useEffect(() => {
    loadAlbums().then(setAlbums)
    loadProgress().then((p) => {
      setProgress(p)
      setReady(true)
    })
  }, [])

  // What the shared panel needs from the screen, kept current on every render.
  bridge.progress = progress
  bridge.albumsWithPhotos = () => albums.filter((a) => a.photoIds.length).map((a) => a.id)
  bridge.onSettings = () => setSettings(snapshot())
  bridge.goHome = () => setScreen('home')
  bridge.openAlbums = () => {
    panel.close()
    setScreen('albums')
  }
  // A fresh start on the chosen level: no half-played board, revisit or waiting little game.
  bridge.setProgress = (level, coins) => setProgress((p) => ({ ...p, level, coins, current: null, revisit: null, pendingBreak: null }))
  bridge.restoreProgress = (p) => setProgress(fromSaved(p))

  useEffect(() => {
    frame.setPage(screen === 'home' ? 'launch' : 'play')
    // Levels and albums scroll under the frame; the page fades out before Home and the gear.
    document.body.classList.toggle('hub-scrolls', screen === 'levels' || screen === 'albums' || screen === 'search-levels' || screen === 'records')
  }, [screen])

  // Save after every change (every word found), but never overwrite saved progress
  // with the defaults before it has loaded.
  const loaded = useRef(false)
  useEffect(() => {
    if (!ready) return
    if (loaded.current) saveProgress(progress)
    loaded.current = true
  }, [progress, ready])

  // Scenery and nature sounds follow the location the player is at, or is visiting again.
  // A Word Search board borrows the painting of one of Quiet Words' places, picked at random
  // for each board (user, 2026-11-28), the same one every time that board opens.
  const activeLevel = progress.revisit?.level ?? progress.level
  const searching = screen === 'search' || (screen === 'home' && card === 'search')
  const board = progress.search.board
  useEffect(() => {
    if (!ready) return
    if (searching) {
      loadIndex().then((index) => {
        const mix = Math.imul(board ^ 0x5bd1e995, 0x45d9f3b)
        const p = index.packs[((mix ^ (mix >>> 15)) >>> 0) % index.packs.length]
        setPlace({ journey: p.journey, packId: p.id, name: p.name })
      })
    } else loadLevel(activeLevel).then((l) => l && setPlace({ journey: l.pack.journey, packId: l.pack.id, name: l.pack.name }))
  }, [activeLevel, ready, searching, board])

  // The panel's Light (Day, Night, or Auto by the clock) decides; it tells us when Auto turns.
  const theme = panel.night ? 'night' : 'day'

  // The nature sounds follow the place (unless the player made their own mix in Settings).
  useEffect(() => {
    bridge.journey = place.journey
    panel.applySound()
  }, [place.journey, theme])

  const scene = useMemo(
    () =>
      pickScene({
        ...place,
        theme,
        mode: settings.sceneryMode,
        albumPhotos: albums.find((a) => a.id === settings.activeAlbum)?.photoIds ?? [],
      }),
    [place, theme, settings.sceneryMode, settings.activeAlbum, albums],
  )

  const update = (patch: Partial<Settings>) => panel.set(patch)

  const albumActions: AlbumActions = {
    create: async (name) => {
      const next = await createAlbum(name)
      setAlbums(next)
      return next
    },
    rename: async (id, name) => setAlbums(await renameAlbum(id, name)),
    remove: async (id) => {
      setAlbums(await deleteAlbum(id))
      if (settings.activeAlbum === id) update({ activeAlbum: null, sceneryMode: 'painted' })
    },
    addPhotos: async (id, files) => {
      const result = await addToAlbum(id, files)
      setAlbums(result.albums)
      return result
    },
    removePhoto: async (albumId, photoId) => setAlbums(await removeFromAlbum(albumId, photoId)),
  }

  useEffect(() => {
    const root = document.documentElement
    root.dataset.theme = theme
    root.classList.toggle('large-text', settings.largeText)
    const meta = document.querySelector('meta[name="theme-color"]')
    meta?.setAttribute('content', theme === 'night' ? '#120800' : '#efe9dc')
  }, [theme, settings.largeText])

  const play = () => setScreen('play')

  return (
    <>
      {(screen === 'home' || screen === 'play' || screen === 'search') && (
        <SceneBackdrop scene={scene} journey={place.journey} packId={place.packId} place={place.name} theme={theme} motion={settings.sceneMotion} />
      )}
      {screen === 'home' && (
        <Home
          ready={ready}
          card={card}
          level={progress.level}
          board={board}
          revisiting={progress.revisit ? place.name : null}
          onCard={setCard}
          onPlay={() => setScreen(card === 'search' ? 'search' : 'play')}
          onLevels={() => setScreen(card === 'search' ? 'search-levels' : 'levels')}
          onRecords={() => setScreen('records')}
        />
      )}
      {screen === 'play' && (
        <Journey
          progress={progress}
          settings={settings}
          onProgress={setProgress}
          onHome={() => setScreen('home')}
          onPostcards={() => setScreen('levels')}
        />
      )}
      {screen === 'levels' && (
        <Postcards
          progress={progress}
          theme={theme}
          onJourney={() => {
            // Back to the journey leaves the revisit behind.
            setProgress((p) => ({ ...p, revisit: null }))
            play()
          }}
          onRevisit={(pack) => {
            setProgress((p) => ({ ...p, revisit: { packId: pack.id, level: pack.firstLevel, current: null } }))
            play()
          }}
        />
      )}
      {screen === 'search' && (
        <SearchGame progress={progress} onProgress={setProgress} onHome={() => setScreen('home')} onLevels={() => setScreen('search-levels')} />
      )}
      {screen === 'search-levels' && (
        <SearchLevels
          progress={progress}
          onPick={(n) => {
            setProgress((p) => ({ ...p, search: { ...p.search, board: n } }))
            setScreen('search')
          }}
        />
      )}
      {screen === 'records' && <Records progress={progress} />}
      {screen === 'albums' && <AlbumsScreen albums={albums} settings={settings} actions={albumActions} onChange={update} />}
    </>
  )
}
