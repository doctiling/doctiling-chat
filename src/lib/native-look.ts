// What the mobile app computes for its own screens, repeated here so the chat inside it matches: the colour of a
// base's card, the greeting, the day line between turns and where a long answer folds.
import type { Language } from '../i18n';

/** One of the four card hues of the app (`.native-tint-N` in styles.css); the same base keeps its colour everywhere. */
export function cardTint(key: string): number {
  let hash = 0;
  for (const ch of key) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 15), 0x45d9f3b) >>> 0;
  return (hash >>> 16) % 4;
}

export function dayPart(hour: number): 'morning' | 'afternoon' | 'evening' {
  return hour >= 5 && hour < 12 ? 'morning' : hour >= 12 && hour < 19 ? 'afternoon' : 'evening';
}

export function longDay(date: Date, language: Language): string {
  return date.toLocaleDateString(language, { weekday: 'long', day: 'numeric', month: 'long' });
}

/** When a turn was said; turns saved without a time, or with a broken one, have none. */
export function turnDate(turn: { timestamp?: string; createdAt?: string }): Date | null {
  const raw = turn.timestamp ?? turn.createdAt;
  const date = raw ? new Date(raw) : null;
  return date && !Number.isNaN(date.getTime()) ? date : null;
}

/** "Hoy" or "Lunes, 23 de noviembre": only the first letter is raised. */
export function dayLabel(date: Date, today: string, language: Language, now = new Date()): string {
  if (date.toDateString() === now.toDateString()) return today;
  const label = longDay(date, language);
  return label.charAt(0).toLocaleUpperCase() + label.slice(1);
}

export function timeLabel(date: Date, language: Language): string {
  return date.toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit' });
}

export function elapsedLabel(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const PREVIEW_MAX = 600;

/** Folds a long answer on a paragraph, line or word, and never inside a fenced block. */
export function previewOf(body: string, max = PREVIEW_MAX): { preview: string; truncated: boolean } {
  if (body.length <= max) return { preview: body, truncated: false };
  const head = body.slice(0, max);
  const cut = Math.max(head.lastIndexOf('\n'), head.lastIndexOf(' '));
  let end = cut > max * 0.5 ? cut : max;
  for (const m of body.matchAll(/^[ \t]*(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^[ \t]*\1[ \t]*$|(?![\s\S]))/gm)) {
    const stop = m.index + m[0].length;
    if (end > m.index && end < stop) end = body.slice(0, m.index).trim() ? m.index : stop;
  }
  return { preview: body.slice(0, end).trimEnd(), truncated: end < body.length };
}
