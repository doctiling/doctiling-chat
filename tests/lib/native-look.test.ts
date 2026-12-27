import { describe, expect, it } from 'vitest';
import { cardTint, dayLabel, dayPart, elapsedLabel, previewOf, turnDate } from '../../src/lib/native-look';
import { quoteOf, splitQuote, withQuote } from '../../src/lib/reply';

describe('what the chat shares with the mobile app', () => {
  it('gives a base the same card hue the app gives it', () => {
    // Values of doctiling-mobile's cardTint (src/lib/card-tints.ts) for these keys.
    expect(['manual-1', 'rh-22', 'con-3', 'inv-5'].map(cardTint)).toEqual([1,2,1,0]);
    expect(cardTint('manual-1')).toBe(cardTint('manual-1'));
  });

  it('greets by the hour, like the app', () => {
    expect([4, 5, 11, 12, 18, 19].map(dayPart)).toEqual(['evening', 'morning', 'morning', 'afternoon', 'afternoon', 'evening']);
  });

  it('names today and raises only the first letter of another day', () => {
    const now = new Date(2026, 11, 26, 10);
    expect(dayLabel(new Date(2026, 11, 26, 1), 'Hoy', 'es', now)).toBe('Hoy');
    expect(dayLabel(new Date(2026, 10, 23), 'Hoy', 'es', now)).toBe('Lunes, 23 de noviembre');
  });

  it('has no date for a turn saved without one or with a broken one', () => {
    expect(turnDate({})).toBeNull();
    expect(turnDate({ timestamp: 'x' })).toBeNull();
    expect(turnDate({ timestamp: '2026-12-26T10:00:00Z' })?.toISOString()).toBe('2026-12-26T10:00:00.000Z');
  });

  it('writes the wait as minutes and seconds', () => {
    expect(elapsedLabel(65_400)).toBe('1:05');
  });
});

describe('previewOf', () => {
  it('leaves a short answer whole and folds a long one on a word', () => {
    expect(previewOf('corta')).toEqual({ preview: 'corta', truncated: false });
    const { preview, truncated } = previewOf('palabra '.repeat(200));
    expect(truncated).toBe(true);
    expect(preview.length).toBeLessThanOrEqual(600);
    expect(preview.endsWith('palabra')).toBe(true);
  });

  it('never cuts a fenced block: it stops before it, or keeps it whole when it comes first', () => {
    const fence = `\`\`\`mermaid\n${'a --> b\n'.repeat(60)}\`\`\``;
    expect(previewOf(`${'x '.repeat(200)}\n\n${fence}\n\nfin`).preview).not.toContain('```');
    expect(previewOf(`${fence}\n\n${'fin '.repeat(100)}`, 300).preview).toBe(fence);
    expect(previewOf(fence.slice(0, -3), 300)).toEqual({ preview: fence.slice(0, -3).trimEnd(), truncated: false });
  });
});

describe('answering a turn', () => {
  it('quotes plain text in one line and splits it back for the bubble', () => {
    const quote = quoteOf('La **garantía** cubre [esto](/x):\n\n- piezas');
    expect(quote).toBe('La garantía cubre esto: - piezas');
    expect(splitQuote(withQuote('¿Y si\nno?', { role: 'agent', text: quote }))).toEqual({ quote, text: '¿Y si\nno?' });
  });

  it('leaves a question without a quote alone', () => {
    expect(withQuote('hola', null)).toBe('hola');
    expect(splitQuote('> hola')).toEqual({ text: '> hola' });
  });
});
