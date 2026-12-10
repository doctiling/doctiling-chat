import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// #61: inside the mobile app the chat sits under a native bar, yet Android's WebView reports the
// status bar as env(safe-area-inset-top) and the chat left ~46 px empty above its header. The notch
// padding belongs to the installed app only (standalone/fullscreen), never to a page in a frame.
const css = readFileSync(path.resolve(__dirname, '../../src/styles.css'), 'utf8');

function outsideMedia(source: string): string {
  let out = '';
  let depth = 0;
  let inMedia = 0;
  for (let i = 0; i < source.length; i++) {
    if (source.startsWith('@media', i) && depth === 0) inMedia = 1;
    const c = source[i];
    if (c === '{') depth++;
    if (c === '}') {
      depth--;
      if (depth === 0 && inMedia) {
        inMedia = 0;
        continue;
      }
    }
    if (!inMedia) out += c;
  }
  return out;
}

describe('safe-area padding [#61]', () => {
  it('applies the top and bottom insets only to the installed app', () => {
    expect(outsideMedia(css)).not.toContain('safe-area-inset-top');
    expect(outsideMedia(css)).not.toContain('safe-area-inset-bottom');
    expect(css).toMatch(/@media \(display-mode: standalone\), \(display-mode: fullscreen\) \{[^@]*\.app-shell[^@]*safe-area-inset-top/);
    expect(css).toMatch(/@media \(display-mode: standalone\), \(display-mode: fullscreen\) \{[^@]*\.safe-bottom[^@]*safe-area-inset-bottom/);
  });
});
