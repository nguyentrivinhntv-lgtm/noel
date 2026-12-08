import { create } from 'zustand';
import { DEFAULT_SONGS, type Song } from '../data/songs';

export type ShapeMode = 'cat' | 'reindeer' | 'tree' | 'auto';
export type ActiveShape = 'cat' | 'reindeer' | 'tree';

/**
 * High-frequency audio reactive metrics updated at 60fps via requestAnimationFrame
 * outside React state to avoid unnecessary component re-renders.
 */
export const audioMetrics = {
  bass: 0,
  mid: 0,
  treble: 0,
  energy: 0,
  meowUntil: 0,
};

interface PlayerState {
  songs: Song[];
  currentIndex: number;
  isPlaying: boolean;
  hasStarted: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  shapeMode: ShapeMode;
  activeShape: ActiveShape;
  catReplayNonce: number;
  catGreetingVisible: boolean;
  catPetNonce: number;
  isPlaylistOpen: boolean;

  setHasStarted: (started: boolean) => void;
  setIsPlaying: (playing: boolean) => void;
  togglePlay: () => void;
  setCurrentTime: (time: number) => void;
  setDuration: (duration: number) => void;
  setVolume: (volume: number) => void;
  selectSong: (index: number) => void;
  nextSong: () => void;
  prevSong: () => void;
  addCustomSong: (song: Song) => void;
  attachLyricsToCurrent: (lrcText: string) => void;
  setShapeMode: (mode: ShapeMode) => void;
  setActiveShape: (shape: ActiveShape) => void;
  triggerCatReplay: () => void;
  setCatGreetingVisible: (visible: boolean) => void;
  petCat: () => void;
  setPlaylistOpen: (open: boolean) => void;
}

export const usePlayerStore = create<PlayerState>((set, get) => ({
  songs: DEFAULT_SONGS,
  currentIndex: 0,
  isPlaying: false,
  hasStarted: false,
  currentTime: 0,
  duration: 0,
  volume: 0.8,
  shapeMode: 'cat',
  activeShape: 'cat',
  catReplayNonce: 0,
  catGreetingVisible: false,
  catPetNonce: 0,
  isPlaylistOpen: false,

  setHasStarted: (hasStarted) => set({ hasStarted }),
  setIsPlaying: (isPlaying) => set({ isPlaying }),
  togglePlay: () => set((s) => ({ isPlaying: !s.isPlaying, hasStarted: true })),
  setCurrentTime: (currentTime) => set({ currentTime }),
  setDuration: (duration) => set({ duration }),
  setVolume: (volume) => set({ volume: Math.max(0, Math.min(1, volume)) }),

  selectSong: (index) => {
    const { songs, shapeMode } = get();
    if (index < 0 || index >= songs.length) return;
    const chosen = songs[index];
    set({
      currentIndex: index,
      currentTime: 0,
      isPlaying: true,
      hasStarted: true,
      activeShape:
        shapeMode === 'auto'
          ? chosen.initialShape ?? 'cat'
          : shapeMode,
    });
  },

  nextSong: () => {
    const { songs, currentIndex } = get();
    const nextIdx = (currentIndex + 1) % songs.length;
    get().selectSong(nextIdx);
  },

  prevSong: () => {
    const { songs, currentIndex, currentTime } = get();
    if (currentTime > 3) {
      set({ currentTime: 0 });
      return;
    }
    const prevIdx = (currentIndex - 1 + songs.length) % songs.length;
    get().selectSong(prevIdx);
  },

  addCustomSong: (song) =>
    set((s) => {
      const nextSongs = [...s.songs, song];
      return {
        songs: nextSongs,
        currentIndex: nextSongs.length - 1,
        currentTime: 0,
        isPlaying: true,
        hasStarted: true,
      };
    }),

  attachLyricsToCurrent: (lrcText) =>
    set((s) => ({
      songs: s.songs.map((song, idx) =>
        idx === s.currentIndex ? { ...song, lrcText } : song
      ),
    })),

  setShapeMode: (shapeMode) =>
    set((s) => ({
      shapeMode,
      activeShape: shapeMode === 'auto' ? s.activeShape : shapeMode,
      catReplayNonce: shapeMode === 'cat' ? s.catReplayNonce + 1 : s.catReplayNonce,
      catGreetingVisible: shapeMode === 'cat' ? false : s.catGreetingVisible,
    })),

  setActiveShape: (activeShape) => set({ activeShape }),
  triggerCatReplay: () =>
    set((s) => ({
      shapeMode: 'cat',
      activeShape: 'cat',
      catReplayNonce: s.catReplayNonce + 1,
      catGreetingVisible: false,
    })),
  setCatGreetingVisible: (catGreetingVisible) => set({ catGreetingVisible }),
  petCat: () =>
    set((state) => ({
      activeShape: 'cat',
      shapeMode: 'cat',
      catPetNonce: state.catPetNonce + 1,
      catGreetingVisible: false,
    })),
  setPlaylistOpen: (isPlaylistOpen) => set({ isPlaylistOpen }),
}));
