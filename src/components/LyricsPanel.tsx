import { useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { Music2 } from 'lucide-react';
import { useLyrics } from '../hooks/useLyrics';
import { usePlayerStore } from '../store/player';

interface LyricsPanelProps {
  onSeek: (time: number) => void;
}

export function LyricsPanel({ onSeek }: LyricsPanelProps) {
  const songs = usePlayerStore((s) => s.songs);
  const currentIndex = usePlayerStore((s) => s.currentIndex);
  const currentTime = usePlayerStore((s) => s.currentTime);

  const currentSong = songs[currentIndex];
  const { lines, activeIndex, loading } = useLyrics(currentSong, currentTime);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const activeLineRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (activeLineRef.current && containerRef.current) {
      activeLineRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }
  }, [activeIndex]);

  return (
    <section className="relative flex h-full flex-col overflow-hidden border-t border-white/10 bg-slate-950/35 backdrop-blur-md lg:border-l lg:border-t-0">
      {/* Song header inside lyrics panel */}
      <div className="flex items-center justify-between border-b border-white/10 px-6 py-3.5">
        <div className="min-w-0">
          <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-amber-300/80">
            Lời bài hát đồng bộ
          </p>
          <h2 className="truncate font-lyrics text-lg font-bold text-white sm:text-xl">
            {currentSong?.title ?? 'Noel Music'}
          </h2>
        </div>
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-amber-300/20 bg-amber-400/10 text-amber-300">
          <Music2 className="h-4 w-4" />
        </div>
      </div>

      {/* Scrollable lyrics list with top/bottom fade masks */}
      <div className="relative flex-1 overflow-hidden">
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-12 bg-gradient-to-b from-[#070d1d] to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-14 bg-gradient-to-t from-[#070d1d] to-transparent" />

        <div
          ref={containerRef}
          className="no-scrollbar h-full overflow-y-auto px-6 py-16 sm:px-10"
        >
          {loading ? (
            <div className="flex h-full items-center justify-center text-sm text-slate-400">
              Đang tải lời bài hát...
            </div>
          ) : lines.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-slate-400">
              <p className="font-lyrics text-lg text-slate-300">Chưa có lời bài hát (.lrc)</p>
              <p className="text-xs text-slate-400/80">
                Bạn có thể tải lên file .lrc cùng nhạc trong danh sách phát.
              </p>
            </div>
          ) : (
            <div className="flex flex-col items-start gap-4 py-12">
              {lines.map((line, idx) => {
                const isActive = idx === activeIndex;
                const isPast = activeIndex > -1 && idx < activeIndex;
                return (
                  <motion.button
                    key={`${line.time}-${idx}`}
                    ref={isActive ? activeLineRef : undefined}
                    type="button"
                    onClick={() => onSeek(line.time)}
                    animate={{
                      opacity: isActive ? 1 : isPast ? 0.38 : 0.56,
                      scale: isActive ? 1.03 : 0.98,
                      x: isActive ? 6 : 0,
                    }}
                    transition={{ duration: 0.28, ease: 'easeOut' }}
                    className={`w-full origin-left cursor-pointer text-left font-lyrics transition-colors hover:opacity-95 ${
                      isActive
                        ? 'text-xl font-bold text-amber-200 drop-shadow-[0_0_14px_rgba(251,191,36,0.55)] sm:text-2xl'
                        : 'text-base font-medium text-slate-300 sm:text-lg'
                    }`}
                  >
                    {line.text}
                  </motion.button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
