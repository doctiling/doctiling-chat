// A job's schedule in words. The studio stores a five-field cron expression; a person reads "every Monday at 8:00",
// not "0 8 * * 1" (QA 2026-12-07, C9). Only the shapes the agent and the studio editor produce are put in words;
// anything else answers null and the caller shows the expression as it is.
import type { Language } from '../i18n';

const DAYS: Record<Language, string[]> = {
  es: ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'],
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
};

const isInt = (s: string, min: number, max: number) => /^\d+$/.test(s) && Number(s) >= min && Number(s) <= max;
const time = (h: string, m: string) => `${Number(h)}:${m.padStart(2, '0')}`;

function dayList(field: string, language: Language): string | null {
  const names = DAYS[language];
  const parts = field.split(',');
  const out: string[] = [];
  for (const part of parts) {
    const range = /^(\d)-(\d)$/.exec(part);
    if (range) {
      const from = Number(range[1]) % 7;
      const to = Number(range[2]) % 7;
      if (Number(range[1]) > 7 || Number(range[2]) > 7) return null;
      out.push(language === 'es' ? `de ${names[from]} a ${names[to]}` : `${names[from]} to ${names[to]}`);
    } else if (isInt(part, 0, 7)) {
      out.push(names[Number(part) % 7]!);
    } else return null;
  }
  if (out.length === 1) return out[0]!;
  const last = out.pop()!;
  return `${out.join(', ')} ${language === 'es' ? 'y' : 'and'} ${last}`;
}

export function describeCron(cron: string, language: Language): string | null {
  const f = cron.trim().split(/\s+/);
  if (f.length !== 5) return null;
  const [min, hour, dom, month, dow] = f as [string, string, string, string, string];
  const es = language === 'es';
  if (month !== '*') return null;
  const every = /^\*\/(\d+)$/.exec(min);
  if (every && hour === '*' && dom === '*' && dow === '*') {
    const n = Number(every[1]);
    return es ? `cada ${n} minutos` : `every ${n} minutes`;
  }
  if (isInt(min, 0, 59) && hour === '*' && dom === '*' && dow === '*') {
    return es ? `cada hora, al minuto ${Number(min)}` : `every hour, at minute ${Number(min)}`;
  }
  const everyHours = /^\*\/(\d+)$/.exec(hour);
  if (isInt(min, 0, 59) && everyHours && dom === '*' && dow === '*') {
    return es ? `cada ${Number(everyHours[1])} horas` : `every ${Number(everyHours[1])} hours`;
  }
  if (!isInt(min, 0, 59) || !isInt(hour, 0, 23)) return null;
  const at = time(hour, min);
  if (dom === '*' && dow === '*') return es ? `todos los días a las ${at}` : `every day at ${at}`;
  if (dom === '*') {
    const days = dayList(dow, language);
    if (!days) return null;
    if (days.startsWith('de ') || /\bto\b/.test(days)) return es ? `${days}, a las ${at}` : `${days}, at ${at}`;
    return es ? `cada ${days} a las ${at}` : `every ${days} at ${at}`;
  }
  if (dow === '*' && isInt(dom, 1, 31)) return es ? `el día ${Number(dom)} de cada mes a las ${at}` : `on day ${Number(dom)} of every month at ${at}`;
  return null;
}
