import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Composer } from '../../src/components/Composer';
import { renderApp } from '../helpers/render';

// #59: on a phone (~400 px) a long placeholder wrapped to two lines inside the one-line box and the
// second line was cut in half. The placeholder stays on one line with an ellipsis; what the person
// types still wraps and grows the box (up to 160 px).
describe('Composer placeholder [#59]', () => {
  it('keeps the placeholder on one line with an ellipsis, never wrapped and cut', () => {
    renderApp(<Composer onSend={vi.fn()} onStop={vi.fn()} running={false} placeholder="Pregunta a esta base (solo lectura)…" />);
    const box = screen.getByRole('textbox');
    expect(box).toHaveAttribute('placeholder', 'Pregunta a esta base (solo lectura)…');
    expect(box.className).toContain('placeholder:truncate');
    // Typed text is not truncated: the box still wraps and grows.
    expect(box.className).not.toMatch(/(^|\s)(truncate|whitespace-nowrap)(\s|$)/);
  });
});
