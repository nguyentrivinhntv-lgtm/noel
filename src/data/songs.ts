export interface Song {
  id: string;
  title: string;
  artist: string;
  audioUrl: string;
  lrcUrl?: string;
  lrcText?: string;
  initialShape?: 'cat' | 'reindeer' | 'tree';
}

export const DEFAULT_SONGS: Song[] = [
  {
    id: 'jingle-bells',
    title: 'Jingle Bells',
    artist: 'Noel Music Box',
    audioUrl: '/songs/jingle-bells.wav',
    lrcUrl: '/lyrics/jingle-bells.lrc',
    initialShape: 'reindeer',
  },
  {
    id: 'we-wish-you',
    title: 'We Wish You a Merry Christmas',
    artist: 'Noel Celesta Ensemble',
    audioUrl: '/songs/we-wish-you.wav',
    lrcUrl: '/lyrics/we-wish-you.lrc',
    initialShape: 'tree',
  },
  {
    id: 'silent-night',
    title: 'Silent Night',
    artist: 'Winter Chimes',
    audioUrl: '/songs/silent-night.wav',
    lrcUrl: '/lyrics/silent-night.lrc',
    initialShape: 'tree',
  },
];
