import { useEffect, useRef } from 'react';
import { playKittenMeow } from '../lib/catSound';
import { audioMetrics, usePlayerStore } from '../store/player';

export function useAudio() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceConnectedRef = useRef(false);

  const songs = usePlayerStore((s) => s.songs);
  const currentIndex = usePlayerStore((s) => s.currentIndex);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const hasStarted = usePlayerStore((s) => s.hasStarted);
  const activeShape = usePlayerStore((s) => s.activeShape);
  const catReplayNonce = usePlayerStore((s) => s.catReplayNonce);
  const catPetNonce = usePlayerStore((s) => s.catPetNonce);
  const volume = usePlayerStore((s) => s.volume);
  const setIsPlaying = usePlayerStore((s) => s.setIsPlaying);
  const setCurrentTime = usePlayerStore((s) => s.setCurrentTime);
  const setDuration = usePlayerStore((s) => s.setDuration);
  const nextSong = usePlayerStore((s) => s.nextSong);

  const currentSong = songs[currentIndex];

  // Create singleton audio element once
  useEffect(() => {
    const audio = new Audio();
    audio.crossOrigin = 'anonymous';
    audio.preload = 'metadata';
    audioRef.current = audio;

    const onTimeUpdate = () => setCurrentTime(audio.currentTime);
    const onLoadedMetadata = () => setDuration(audio.duration || 0);
    const onEnded = () => nextSong();

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('loadedmetadata', onLoadedMetadata);
    audio.addEventListener('ended', onEnded);

    return () => {
      audio.pause();
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
      audio.removeEventListener('ended', onEnded);
    };
  }, [nextSong, setCurrentTime, setDuration]);

  // Load new song URL when currentIndex or songs list changes
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !currentSong) return;

    audio.src = currentSong.audioUrl;
    audio.load();
    setCurrentTime(0);

    if (usePlayerStore.getState().isPlaying) {
      audio.play().catch(() => {
        setIsPlaying(false);
      });
    }
  }, [currentSong?.id, currentSong?.audioUrl, setCurrentTime, setIsPlaying]);

  // Sync volume
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = volume;
    }
  }, [volume]);

  // Sync play / pause & lazy-init Web Audio AnalyserNode on first user gesture
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const ensureAnalyser = async () => {
      if (!ctxRef.current) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtx();
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.78;

        if (!sourceConnectedRef.current) {
          const source = ctx.createMediaElementSource(audio);
          source.connect(analyser);
          analyser.connect(ctx.destination);
          sourceConnectedRef.current = true;
        }

        ctxRef.current = ctx;
        analyserRef.current = analyser;
      }
      if (ctxRef.current.state === 'suspended') {
        await ctxRef.current.resume();
      }
    };

    if (isPlaying) {
      ensureAnalyser()
        .then(() => audio.play())
        .catch(() => {
          setIsPlaying(false);
        });
    } else {
      audio.pause();
    }
  }, [isPlaying, setIsPlaying]);

  // Sample frequency bins into audioMetrics at animation frame rate
  useEffect(() => {
    let rafId = 0;
    let freqData: Uint8Array<ArrayBuffer> | null = null;

    const tick = () => {
      const analyser = analyserRef.current;
      if (analyser && usePlayerStore.getState().isPlaying) {
        if (!freqData || freqData.length !== analyser.frequencyBinCount) {
          freqData = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
        }
        analyser.getByteFrequencyData(freqData);

        let bassSum = 0;
        for (let i = 0; i < 8; i++) bassSum += freqData[i];
        let midSum = 0;
        for (let i = 8; i < 36; i++) midSum += freqData[i];
        let trebleSum = 0;
        for (let i = 36; i < Math.min(80, freqData.length); i++) trebleSum += freqData[i];

        const bass = bassSum / (8 * 255);
        const mid = midSum / (28 * 255);
        const treble = trebleSum / (44 * 255);

        audioMetrics.bass = audioMetrics.bass * 0.35 + bass * 0.65;
        audioMetrics.mid = audioMetrics.mid * 0.4 + mid * 0.6;
        audioMetrics.treble = audioMetrics.treble * 0.45 + treble * 0.55;
        audioMetrics.energy = audioMetrics.bass * 0.5 + audioMetrics.mid * 0.35 + audioMetrics.treble * 0.15;
      } else {
        // Gentle decay when paused
        audioMetrics.bass *= 0.92;
        audioMetrics.mid *= 0.92;
        audioMetrics.treble *= 0.92;
        audioMetrics.energy *= 0.92;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Periodic cute kitten "Meow~" once in a while when Cat Noel scene is active
  useEffect(() => {
    if (!hasStarted || activeShape !== 'cat') return;

    const triggerMeow = () => {
      if (document.hidden) return;
      const ctx = ctxRef.current;
      const state = usePlayerStore.getState();
      if (!ctx || state.activeShape !== 'cat' || !state.hasStarted) return;

      const doPlay = () => {
        playKittenMeow(ctx, state.volume);
        audioMetrics.meowUntil = performance.now() + 650;
      };

      if (ctx.state === 'suspended') {
        ctx.resume().then(doPlay).catch(() => {});
      } else {
        doPlay();
      }
    };

    // First meow right after wave reveal (~6.2s), then once every 14s
    const initialTimer = window.setTimeout(triggerMeow, 6200);
    const intervalTimer = window.setInterval(triggerMeow, 14000);

    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(intervalTimer);
    };
  }, [hasStarted, activeShape, catReplayNonce]);

  useEffect(() => {
    if (catPetNonce === 0 || !hasStarted || activeShape !== 'cat') return;

    const ctx = ctxRef.current;
    if (!ctx) return;

    const doPlay = () => {
      playKittenMeow(ctx, usePlayerStore.getState().volume);
      audioMetrics.meowUntil = performance.now() + 650;
    };

    if (ctx.state === 'suspended') {
      ctx.resume().then(doPlay).catch(() => {});
    } else {
      doPlay();
    }
  }, [catPetNonce, hasStarted, activeShape]);

  const seek = (time: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = time;
    setCurrentTime(time);
  };

  return { seek, currentSong };
}
