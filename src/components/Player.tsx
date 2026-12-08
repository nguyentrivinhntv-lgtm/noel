import { useState, type ChangeEvent } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  ListMusic,
  Upload,
  X,
} from 'lucide-react';
import { usePlayerStore } from '../store/player';

interface PlayerProps {
  onSeek: (time: number) => void;
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function Player({ onSeek }: PlayerProps) {
  const songs = usePlayerStore((s) => s.songs);
  const currentIndex = usePlayerStore((s) => s.currentIndex);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const currentTime = usePlayerStore((s) => s.currentTime);
  const duration = usePlayerStore((s) => s.duration);
  const volume = usePlayerStore((s) => s.volume);
  const isPlaylistOpen = usePlayerStore((s) => s.isPlaylistOpen);

  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const nextSong = usePlayerStore((s) => s.nextSong);
  const prevSong = usePlayerStore((s) => s.prevSong);
  const selectSong = usePlayerStore((s) => s.selectSong);
  const setVolume = usePlayerStore((s) => s.setVolume);
  const setPlaylistOpen = usePlayerStore((s) => s.setPlaylistOpen);
  const addCustomSong = usePlayerStore((s) => s.addCustomSong);
  const attachLyricsToCurrent = usePlayerStore((s) => s.attachLyricsToCurrent);

  const [prevVolume, setPrevVolume] = useState(0.8);

  const currentSong = songs[currentIndex];
  const progress = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  const toggleMute = () => {
    if (volume > 0) {
      setPrevVolume(volume);
      setVolume(0);
    } else {
      setVolume(prevVolume || 0.8);
    }
  };

  const handleUploadFiles = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    const audioFile = files.find((f) => /\.(mp3|wav|ogg|m4a|flac)$/i.test(f.name));
    const lrcFile = files.find((f) => /\.(lrc|srt)$/i.test(f.name));

    if (!audioFile && lrcFile) {
      const lrcText = await lrcFile.text();
      attachLyricsToCurrent(lrcText);
      setPlaylistOpen(false);
      e.target.value = '';
      return;
    }

    if (!audioFile) {
      e.target.value = '';
      return;
    }

    const audioUrl = URL.createObjectURL(audioFile);
    const lrcText = lrcFile ? await lrcFile.text() : undefined;
    const cleanTitle = audioFile.name.replace(/\.[^.]+$/, '');

    addCustomSong({
      id: `custom-${Date.now()}`,
      title: cleanTitle,
      artist: 'Tệp cá nhân',
      audioUrl,
      lrcText,
      initialShape: 'cat',
    });
    setPlaylistOpen(false);
    e.target.value = '';
  };

  return (
    <>
      {/* Playlist Drawer */}
      {isPlaylistOpen && (
        <div className="fixed inset-0 z-40 flex items-end justify-end bg-black/45 backdrop-blur-xs sm:items-center sm:p-6">
          <div className="flex max-h-[75vh] w-full flex-col overflow-hidden rounded-t-2xl border border-white/15 bg-[#0a1328]/95 shadow-2xl sm:max-w-md sm:rounded-2xl">
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
              <div>
                <h3 className="font-festive text-2xl text-amber-200">Danh sách nhạc Noel</h3>
                <p className="text-xs text-slate-400">Chọn bài hoặc thêm nhạc .mp3 + .lrc</p>
              </div>
              <button
                type="button"
                onClick={() => setPlaylistOpen(false)}
                className="rounded-full p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="no-scrollbar flex-1 space-y-1.5 overflow-y-auto p-3">
              {songs.map((song, idx) => {
                const active = idx === currentIndex;
                return (
                  <button
                    key={song.id}
                    type="button"
                    onClick={() => {
                      selectSong(idx);
                      setPlaylistOpen(false);
                    }}
                    className={`flex w-full items-center justify-between rounded-xl px-4 py-3 text-left transition ${
                      active
                        ? 'border border-amber-400/35 bg-amber-400/15 text-amber-100'
                        : 'border border-transparent text-slate-200 hover:bg-white/5'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{song.title}</p>
                      <p className="truncate text-xs text-slate-400">{song.artist}</p>
                    </div>
                    {active && (
                      <span className="ml-3 shrink-0 rounded-full bg-amber-400/20 px-2.5 py-0.5 text-[11px] font-medium text-amber-200">
                        {isPlaying ? 'Đang phát' : 'Đã chọn'}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="border-t border-white/10 p-4">
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-amber-300/35 bg-amber-400/10 px-4 py-2.5 text-xs font-medium text-amber-200 transition hover:bg-amber-400/20">
                <Upload className="h-4 w-4" />
                <span>Tải nhạc (.mp3/.wav) &amp; lời (.lrc/.srt) từ máy</span>
                <input
                  type="file"
                  multiple
                  accept="audio/*,.lrc,.srt"
                  onChange={handleUploadFiles}
                  className="hidden"
                />
              </label>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Player Bar */}
      <footer className="relative z-20 border-t border-white/10 bg-slate-950/75 px-4 py-3 backdrop-blur-xl sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-6">
          {/* Track info (desktop left) */}
          <div className="hidden min-w-0 sm:block sm:w-52">
            <p className="truncate text-sm font-semibold text-white">
              {currentSong?.title ?? 'Noel Music'}
            </p>
            <p className="truncate text-xs text-slate-400">{currentSong?.artist}</p>
          </div>

          {/* Transport + Progress */}
          <div className="flex flex-1 items-center gap-3 sm:gap-4">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Bài trước"
                onClick={prevSong}
                className="rounded-full p-2 text-slate-300 transition hover:bg-white/10 hover:text-white"
              >
                <SkipBack className="h-4 w-4" />
              </button>

              <button
                type="button"
                aria-label={isPlaying ? 'Tạm dừng' : 'Phát nhạc'}
                onClick={togglePlay}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-amber-300 to-amber-500 text-slate-950 shadow-[0_0_20px_rgba(251,191,36,0.5)] transition hover:scale-105 active:scale-95"
              >
                {isPlaying ? (
                  <Pause className="h-4 w-4 fill-current" />
                ) : (
                  <Play className="ml-0.5 h-4 w-4 fill-current" />
                )}
              </button>

              <button
                type="button"
                aria-label="Bài tiếp theo"
                onClick={nextSong}
                className="rounded-full p-2 text-slate-300 transition hover:bg-white/10 hover:text-white"
              >
                <SkipForward className="h-4 w-4" />
              </button>
            </div>

            {/* Seek slider */}
            <div className="flex flex-1 items-center gap-2.5">
              <span className="w-10 text-right text-[11px] tabular-nums text-slate-400">
                {formatTime(currentTime)}
              </span>
              <input
                type="range"
                min={0}
                max={duration || 1}
                step={0.1}
                value={currentTime}
                onChange={(e) => onSeek(Number(e.target.value))}
                aria-label="Thanh tiến trình"
                className="noel-range h-1 flex-1 rounded-full"
                style={{
                  background: `linear-gradient(to right, #fbbf24 ${progress}%, rgba(255,255,255,0.16) ${progress}%)`,
                }}
              />
              <span className="w-10 text-[11px] tabular-nums text-slate-400">
                {formatTime(duration)}
              </span>
            </div>
          </div>

          {/* Volume & Playlist */}
          <div className="hidden items-center gap-3 sm:flex">
            <button
              type="button"
              aria-label={volume === 0 ? 'Bật tiếng' : 'Tắt tiếng'}
              onClick={toggleMute}
              className="rounded-full p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
            >
              {volume === 0 ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>

            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              aria-label="Âm lượng"
              className="noel-range w-20 rounded-full"
              style={{
                background: `linear-gradient(to right, #fde68a ${volume * 100}%, rgba(255,255,255,0.16) ${volume * 100}%)`,
              }}
            />

            <button
              type="button"
              onClick={() => setPlaylistOpen(true)}
              className="flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-white/10"
            >
              <ListMusic className="h-3.5 w-3.5 text-amber-300" />
              <span>Danh sách</span>
            </button>
          </div>
        </div>
      </footer>
    </>
  );
}
