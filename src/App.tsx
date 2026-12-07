import { ListMusic, Volume2, Play } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ParticleStage } from './components/ParticleStage';
import { LyricsPanel } from './components/LyricsPanel';
import { Player } from './components/Player';
import { Snow } from './components/Snow';
import { useAudio } from './hooks/useAudio';
import { usePlayerStore } from './store/player';

export function App() {
  const { seek, currentSong } = useAudio();
  const hasStarted = usePlayerStore((s) => s.hasStarted);
  const setHasStarted = usePlayerStore((s) => s.setHasStarted);
  const setIsPlaying = usePlayerStore((s) => s.setIsPlaying);
  const setPlaylistOpen = usePlayerStore((s) => s.setPlaylistOpen);
  const triggerCatReplay = usePlayerStore((s) => s.triggerCatReplay);

  const handleStart = () => {
    setHasStarted(true);
    setIsPlaying(true);
    if (usePlayerStore.getState().activeShape === 'cat') {
      triggerCatReplay();
    }
  };

  return (
    <div className="relative flex h-dvh w-screen flex-col overflow-hidden bg-[radial-gradient(ellipse_at_top,_#14274e_0%,_#091326_48%,_#120814_100%)] text-slate-100">
      {/* Falling snow background */}
      <Snow />

      {/* Top Navigation */}
      <header className="relative z-20 flex items-center justify-between border-b border-white/10 bg-slate-950/50 px-4 py-2.5 backdrop-blur-md sm:px-6">
        <div className="flex items-center gap-3">
          <span className="text-2xl" aria-hidden="true">
            🎄
          </span>
          <div>
            <h1 className="font-festive text-2xl leading-none tracking-wide text-amber-200 sm:text-3xl">
              Noel Music
            </h1>
          </div>
          {currentSong && (
            <span className="hidden rounded-full border border-emerald-400/25 bg-emerald-400/10 px-3 py-0.5 text-xs text-emerald-200 md:inline-flex">
              {currentSong.title}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <AnimatePresence>
            {!hasStarted && (
              <motion.button
                type="button"
                onClick={handleStart}
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-amber-300 via-amber-400 to-amber-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 shadow-[0_0_16px_rgba(251,191,36,0.45)] transition hover:scale-105 active:scale-95"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>Bật nhạc Noel</span>
                <Volume2 className="h-3.5 w-3.5" />
              </motion.button>
            )}
          </AnimatePresence>

          <button
            type="button"
            onClick={() => setPlaylistOpen(true)}
            className="flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-white/10"
          >
            <ListMusic className="h-4 w-4 text-amber-300" />
            <span>Chọn bài hát</span>
          </button>
        </div>
      </header>

      {/* Main Split View: ASCII Cat / Noel Scene on Left + Synced Lyrics on Right */}
      <main className="relative z-10 grid min-h-0 flex-1 grid-cols-1 grid-rows-[54%_46%] lg:grid-cols-[1.18fr_0.82fr] lg:grid-rows-1">
        <ParticleStage />
        <LyricsPanel onSeek={seek} />
      </main>

      {/* Bottom Audio Player */}
      <Player onSeek={seek} />
    </div>
  );
}

export default App;
