import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Music2,
  Search,
  Sparkles,
  Check,
  Download,
  Clock,
  Edit3,
  X,
  Timer,
} from 'lucide-react';
import { useLyrics } from '../hooks/useLyrics';
import { usePlayerStore } from '../store/player';

interface LyricsPanelProps {
  onSeek: (time: number) => void;
}

interface LrcLibResult {
  id: number;
  trackName: string;
  artistName: string;
  duration: number;
  syncedLyrics: string | null;
  plainLyrics: string | null;
}

function formatLrcTag(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const cs = Math.floor((safe % 1) * 100);
  return `[${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}.${cs
    .toString()
    .padStart(2, '0')}]`;
}

export function LyricsPanel({ onSeek }: LyricsPanelProps) {
  const songs = usePlayerStore((s) => s.songs);
  const currentIndex = usePlayerStore((s) => s.currentIndex);
  const currentTime = usePlayerStore((s) => s.currentTime);
  const duration = usePlayerStore((s) => s.duration);
  const attachLyricsToCurrent = usePlayerStore((s) => s.attachLyricsToCurrent);

  const currentSong = songs[currentIndex];
  const { lines, activeIndex, loading } = useLyrics(currentSong, currentTime);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const activeLineRef = useRef<HTMLButtonElement | null>(null);

  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [results, setResults] = useState<LrcLibResult[]>([]);
  const [draftText, setDraftText] = useState('');
  const [tapMode, setTapMode] = useState(false);
  const [tapLines, setTapLines] = useState<{ time: number | null; text: string }[]>([]);
  const [tapCursor, setTapCursor] = useState(0);

  useEffect(() => {
    if (activeLineRef.current && containerRef.current && !isEditorOpen) {
      activeLineRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }
  }, [activeIndex, isEditorOpen]);

  // Reset editor search when switching tracks
  useEffect(() => {
    setSearchQuery(currentSong?.title ?? '');
    setResults([]);
    setSearchError('');
    setTapMode(false);
  }, [currentSong?.id, currentSong?.title]);

  const openEditor = () => {
    if (lines.length > 0 && !draftText) {
      setDraftText(lines.map((l) => `${formatLrcTag(l.time)}${l.text}`).join('\n'));
    }
    setSearchQuery(currentSong?.title ?? '');
    setIsEditorOpen(true);
  };

  const handleSearchLrcLib = async () => {
    const q = searchQuery.trim();
    if (!q) return;
    setSearching(true);
    setSearchError('');
    setResults([]);
    try {
      const res = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(q)}`);
      if (!res.ok) throw new Error('Search failed');
      const data = (await res.json()) as LrcLibResult[];
      setResults(data.slice(0, 6));
      if (data.length === 0) {
        setSearchError('Không tìm thấy lời trên LRCLIB. Bạn có thể tự dán lời ở ô bên dưới.');
      }
    } catch {
      setSearchError('Không kết nối được LRCLIB. Bạn vẫn có thể tự dán lời ở ô bên dưới.');
    } finally {
      setSearching(false);
    }
  };

  const applyLrcText = (raw: string) => {
    const cleaned = raw.trim();
    if (!cleaned) return;
    attachLyricsToCurrent(cleaned);
    setIsEditorOpen(false);
    setTapMode(false);
  };

  const handleAutoDistribute = () => {
    const rawLines = draftText
      .split(/\r?\n/)
      .map((l) => l.replace(/\[\d+:\d+(?:\.\d+)?\]/g, '').trim())
      .filter(Boolean);
    if (rawLines.length === 0) return;

    const totalSec = duration > 10 ? duration - 4 : rawLines.length * 3.5;
    const step = totalSec / rawLines.length;
    const lrc = rawLines
      .map((text, idx) => `${formatLrcTag(idx * step + 1.0)}${text}`)
      .join('\n');
    setDraftText(lrc);
    applyLrcText(lrc);
  };

  const startTapSync = () => {
    const rawLines = draftText
      .split(/\r?\n/)
      .map((l) => l.replace(/\[\d+:\d+(?:\.\d+)?\]/g, '').trim())
      .filter(Boolean);
    if (rawLines.length === 0) return;
    setTapLines(rawLines.map((text) => ({ time: null, text })));
    setTapCursor(0);
    setTapMode(true);
  };

  const stampCurrentLine = () => {
    if (tapCursor >= tapLines.length) return;
    const stampedTime = usePlayerStore.getState().currentTime;
    const next = tapLines.map((item, idx) =>
      idx === tapCursor ? { ...item, time: stampedTime } : item
    );
    setTapLines(next);
    const nextIdx = tapCursor + 1;
    setTapCursor(nextIdx);

    if (nextIdx >= next.length) {
      const generated = next
        .map((item) => `${formatLrcTag(item.time ?? 0)}${item.text}`)
        .join('\n');
      setDraftText(generated);
      applyLrcText(generated);
    }
  };

  const finishTapEarly = () => {
    const generated = tapLines
      .filter((item) => item.time !== null)
      .map((item) => `${formatLrcTag(item.time ?? 0)}${item.text}`)
      .join('\n');
    if (generated) {
      setDraftText(generated);
      applyLrcText(generated);
    } else {
      setTapMode(false);
    }
  };

  const handleDownloadLrc = () => {
    const content =
      draftText.trim() || lines.map((l) => `${formatLrcTag(l.time)}${l.text}`).join('\n');
    if (!content) return;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${currentSong?.title || 'lyrics'}.lrc`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="relative flex h-full flex-col overflow-hidden border-t border-white/10 bg-slate-950/35 backdrop-blur-md lg:border-l lg:border-t-0">
      {/* Song header inside lyrics panel */}
      <div className="flex items-center justify-between gap-2 border-b border-white/10 px-5 py-3.5 sm:px-6">
        <div className="min-w-0">
          <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-amber-300/80">
            Lời bài hát đồng bộ
          </p>
          <h2 className="truncate font-lyrics text-lg font-bold text-white sm:text-xl">
            {currentSong?.title ?? 'Noel Music'}
          </h2>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => (isEditorOpen ? setIsEditorOpen(false) : openEditor())}
            className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/25 bg-amber-400/10 px-3 py-1.5 text-xs font-medium text-amber-200 transition hover:bg-amber-400/20"
          >
            {isEditorOpen ? (
              <>
                <X className="h-3.5 w-3.5" />
                <span>Đóng</span>
              </>
            ) : (
              <>
                <Edit3 className="h-3.5 w-3.5" />
                <span>Tìm / Tạo .lrc</span>
              </>
            )}
          </button>

          <div className="hidden h-9 w-9 items-center justify-center rounded-full border border-amber-300/20 bg-amber-400/10 text-amber-300 sm:flex">
            <Music2 className="h-4 w-4" />
          </div>
        </div>
      </div>

      {isEditorOpen ? (
        <div className="no-scrollbar flex flex-1 flex-col gap-3 overflow-y-auto p-4 sm:p-6">
          {/* 1. Search LRCLIB */}
          <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-3.5">
            <p className="mb-2 text-xs font-medium text-amber-200">
              Tìm lời đồng bộ (.lrc) từ cộng đồng LRCLIB
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSearchLrcLib();
                }}
                placeholder="VD: Vùng An Toàn B Ray"
                className="min-w-0 flex-1 rounded-xl border border-white/15 bg-slate-950/70 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-amber-300/50 focus:outline-none"
              />
              <button
                type="button"
                disabled={searching}
                onClick={handleSearchLrcLib}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-amber-400/20 px-3.5 py-2 text-xs font-medium text-amber-200 transition hover:bg-amber-400/30 disabled:opacity-50"
              >
                <Search className="h-3.5 w-3.5" />
                <span>{searching ? 'Đang tìm...' : 'Tìm'}</span>
              </button>
            </div>

            {searchError && <p className="mt-2 text-xs text-rose-300/90">{searchError}</p>}

            {results.length > 0 && (
              <div className="mt-2.5 max-h-40 space-y-1.5 overflow-y-auto pr-1">
                {results.map((item) => {
                  const hasSynced = Boolean(item.syncedLyrics);
                  const hasPlain = Boolean(item.plainLyrics);
                  if (!hasSynced && !hasPlain) return null;
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-950/55 px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-white">
                          {item.trackName}
                        </p>
                        <p className="truncate text-[11px] text-slate-400">
                          {item.artistName} ·{' '}
                          <span className={hasSynced ? 'text-emerald-300' : 'text-amber-300'}>
                            {hasSynced ? 'Có sẵn .lrc đồng bộ' : 'Chỉ có lời thô'}
                          </span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (item.syncedLyrics) {
                            setDraftText(item.syncedLyrics);
                            applyLrcText(item.syncedLyrics);
                          } else if (item.plainLyrics) {
                            setDraftText(item.plainLyrics);
                            setResults([]);
                          }
                        }}
                        className="shrink-0 rounded-lg bg-emerald-400/20 px-2.5 py-1 text-[11px] font-medium text-emerald-200 hover:bg-emerald-400/30"
                      >
                        {hasSynced ? 'Dùng ngay' : 'Chép vào ô sửa'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 2. Tap-sync mode OR manual paste/edit */}
          {tapMode ? (
            <div className="flex flex-1 flex-col justify-between rounded-2xl border border-amber-300/25 bg-slate-900/70 p-4">
              <div>
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>
                    Canh nhịp trực tiếp ({tapCursor}/{tapLines.length})
                  </span>
                  <span className="tabular-nums text-amber-300">{formatLrcTag(currentTime)}</span>
                </div>

                <div className="mt-5 space-y-2.5 text-center">
                  <p className="text-[11px] uppercase tracking-wider text-amber-300/80">
                    Bấm nút khi câu này bắt đầu hát:
                  </p>
                  <p className="font-lyrics text-xl font-bold text-amber-200">
                    {tapLines[tapCursor]?.text ?? 'Hoàn tất!'}
                  </p>
                  {tapLines[tapCursor + 1] && (
                    <p className="font-lyrics text-sm text-slate-400">
                      Tiếp theo: {tapLines[tapCursor + 1].text}
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-5 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={stampCurrentLine}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-300 to-amber-500 px-4 py-3 text-sm font-semibold text-slate-950 shadow-lg transition active:scale-95"
                >
                  <Timer className="h-4 w-4" />
                  <span>Gắn mốc {formatLrcTag(currentTime)}</span>
                </button>
                <button
                  type="button"
                  onClick={finishTapEarly}
                  className="rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs text-slate-200 hover:bg-white/10"
                >
                  Lưu &amp; Xong
                </button>
                <button
                  type="button"
                  onClick={() => setTapMode(false)}
                  className="rounded-xl border border-white/15 px-3 py-2 text-xs text-slate-400 hover:text-white"
                >
                  Hủy
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-1 flex-col gap-2.5">
              <textarea
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                placeholder={`Dán lời bài hát (mỗi câu 1 dòng) hoặc mã .lrc vào đây...\nVD:\n[00:12.00]Câu hát đầu tiên...\nHoặc dán lời thường rồi bấm "Canh nhịp" / "Tự chia đều"`}
                className="no-scrollbar min-h-[160px] flex-1 resize-none rounded-2xl border border-white/15 bg-slate-950/65 p-3.5 font-mono text-xs leading-relaxed text-slate-200 placeholder:text-slate-500 focus:border-amber-300/50 focus:outline-none"
              />

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => applyLrcText(draftText)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-semibold text-slate-950 transition hover:bg-amber-300"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>Áp dụng .lrc</span>
                </button>

                <button
                  type="button"
                  onClick={startTapSync}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/30 bg-amber-400/10 px-3 py-2 text-xs font-medium text-amber-200 hover:bg-amber-400/20"
                >
                  <Clock className="h-3.5 w-3.5" />
                  <span>Canh nhịp theo nhạc</span>
                </button>

                <button
                  type="button"
                  onClick={handleAutoDistribute}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/10"
                >
                  <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                  <span>Tự chia đều</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadLrc}
                  className="ml-auto inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-white/10 hover:text-white"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Tải .lrc</span>
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Scrollable lyrics list with top/bottom fade masks */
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
              <div className="flex h-full flex-col items-center justify-center gap-3 text-center text-slate-400">
                <p className="font-lyrics text-lg text-slate-300">Chưa có lời bài hát (.lrc / .srt)</p>
                <p className="max-w-xs text-xs text-slate-400/80">
                  Nạp file .lrc hoặc .srt (từ Whisper), tìm trên LRCLIB, hoặc dán lời rồi canh nhịp trực tiếp.
                </p>
                <button
                  type="button"
                  onClick={openEditor}
                  className="mt-1 inline-flex items-center gap-2 rounded-full border border-amber-300/35 bg-amber-400/15 px-4 py-2 text-xs font-semibold text-amber-200 transition hover:bg-amber-400/25"
                >
                  <Search className="h-3.5 w-3.5" />
                  <span>Tìm / Tạo lời .lrc ngay</span>
                </button>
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
      )}
    </section>
  );
}
