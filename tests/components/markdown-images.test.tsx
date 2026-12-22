// Owner report 2026-12-22: a document's photo never showed in the public chat.
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { Markdown } from '../../src/components/Markdown';
import { ImageRouteProvider, publicImageRoute } from '../../src/lib/answer-image';

const PHOTO = 'Mira:\n\n![Moto roja](/api/table-images/kb1-img_2?size=full)';

describe('images in an answer', () => {
  it('a document image is drawn, through the session in the studio chat', () => {
    render(<Markdown markdown={PHOTO} references />);
    expect(screen.getByRole('img', { name: 'Moto roja' })).toHaveAttribute('src', '/api/table-images/kb1-img_2?size=full');
  });

  it('and through the chat link for a visitor', () => {
    render(
      <ImageRouteProvider value={publicImageRoute('AbC')}>
        <Markdown markdown={PHOTO} references />
      </ImageRouteProvider>,
    );
    expect(screen.getByRole('img')).toHaveAttribute('src', '/api/public/chat/AbC/images/kb1-img_2?size=full');
  });

  it('one hosted elsewhere is a link, never loaded by itself', () => {
    render(<Markdown markdown="![logo](https://x.test/a.png)" />);
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'logo' })).toHaveAttribute('href', 'https://x.test/a.png');
  });

  it('no other address is followed, and an unreadable image leaves its description', () => {
    const { unmount } = render(<Markdown markdown="![x](javascript:alert) ![y](/api/table-images/../../admin)" />);
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    unmount();
    render(<Markdown markdown={PHOTO} />);
    fireEvent.error(screen.getByRole('img'));
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.getByText('Moto roja')).toBeInTheDocument();
  });
});
