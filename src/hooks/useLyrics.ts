import { useEffect, useMemo, useState } from 'react';
import { parseLrc, type LyricLine } from '../lib/parseLrc';
import type { Song } from '../data/songs';

export function useLyrics(song: Song | undefined, currentTime: number) {
  const [lines, setLines] = useState<LyricLine[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!song) {
      setLines([]);
      return;
    }

    if (song.lrcText) {
      setLines(parseLrc(song.lrcText));
      return;
    }

    if (!song.lrcUrl) {
      setLines([]);
      return;
    }

    setLoading(true);
    fetch(song.lrcUrl)
      .then((res) => (res.ok ? res.text() : ''))
      .then((text) => {
        if (!cancelled) {
          setLines(text ? parseLrc(text) : []);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLines([]);
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [song?.id, song?.lrcUrl, song?.lrcText]);

  const activeIndex = useMemo(() => {
    let idx = -1;
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].time <= currentTime + 0.08) {
        idx = i;
      } else {
        break;
      }
    }
    return idx;
  }, [lines, currentTime]);

  return { lines, activeIndex, loading };
}
