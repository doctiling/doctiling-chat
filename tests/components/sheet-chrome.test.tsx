// Owner 2026-12-03: a panel opens without a line across its top and without a ring on its ✕.
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Sheet } from '../../src/components/Sheet';
import { renderApp } from '../helpers/render';

describe('Sheet chrome', () => {
  it('focuses the panel, not its close button, when it opens', async () => {
    renderApp(
      <Sheet open onOpenChange={() => {}} heading="Panel">
        <p>Contenido</p>
      </Sheet>,
    );
    const dialog = await screen.findByRole('dialog');
    expect(document.activeElement).toBe(dialog);
    expect(screen.getByRole('button', { name: 'Close' })).not.toHaveFocus();
  });

  it('draws no border line above the title', async () => {
    renderApp(
      <Sheet open onOpenChange={() => {}} heading="Panel">
        <p>Contenido</p>
      </Sheet>,
    );
    const dialog = await screen.findByRole('dialog');
    expect(dialog.querySelector('.border-b')).toBeNull();
  });
});
