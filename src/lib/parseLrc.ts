export interface LyricLine {
  time: number;
  text: string;
}

const TIME_TAG_REGEX = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;

export function parseLrc(rawText: string): LyricLine[] {
  const lines: LyricLine[] = [];

  for (const rawLine of rawText.split(/\r?\n/)) {
    const matches = [...rawLine.matchAll(TIME_TAG_REGEX)];
    if (matches.length === 0) continue;

    const text = rawLine.replace(TIME_TAG_REGEX, '').trim();
    if (!text) continue;

    for (const match of matches) {
      const minutes = Number(match[1]);
      const seconds = Number(match[2]);
      const fracStr = match[3] ?? '0';
      const millis = fracStr.length === 3 ? Number(fracStr) / 1000 : Number(fracStr) / 100;
      const time = minutes * 60 + seconds + millis;
      lines.push({ time, text });
    }
  }

  return lines.sort((a, b) => a.time - b.time);
}
