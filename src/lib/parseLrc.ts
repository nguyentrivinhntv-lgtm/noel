export interface LyricLine {
  time: number;
  text: string;
}

const TIME_TAG_REGEX = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;
const SRT_TIME_REGEX =
  /(\d{1,2}):(\d{2}):(\d{2})[,.](\d{3})\s*-->\s*(\d{1,2}):(\d{2}):(\d{2})[,.](\d{3})/;

function parseSrtTimestamp(h: string, m: string, s: string, ms: string): number {
  return Number(h) * 3600 + Number(m) * 60 + Number(s) + Number(ms) / 1000;
}

/**
 * Parses either standard .lrc lyrics or .srt subtitle files (such as Whisper output).
 */
export function parseLrc(rawText: string): LyricLine[] {
  const lines: LyricLine[] = [];

  // Detect .srt format (contains "HH:MM:SS,mmm --> HH:MM:SS,mmm")
  if (SRT_TIME_REGEX.test(rawText)) {
    const blocks = rawText.trim().split(/\r?\n\s*\r?\n/);
    for (const block of blocks) {
      const blockLines = block.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const timeLineIdx = blockLines.findIndex((l) => SRT_TIME_REGEX.test(l));
      if (timeLineIdx === -1) continue;

      const match = blockLines[timeLineIdx].match(SRT_TIME_REGEX);
      if (!match) continue;

      const time = parseSrtTimestamp(match[1], match[2], match[3], match[4]);
      const text = blockLines
        .slice(timeLineIdx + 1)
        .join(' ')
        .replace(/<[^>]+>/g, '')
        .trim();
      if (text) lines.push({ time, text });
    }
    return lines.sort((a, b) => a.time - b.time);
  }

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
