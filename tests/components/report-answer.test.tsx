import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { TurnList } from '../../src/components/TurnList';
import { ApiError } from '../../src/lib/api';
import { renderApp } from '../helpers/render';

// Google Play: an AI answer can be reported without leaving the app that shows this chat.
const turns = [
  { id: 'u1', role: 'user' as const, content: '¿Qué cubre?' },
  { id: 'a1', role: 'agent' as const, content: 'Cubre 12 meses.' },
  { id: 'a2', role: 'agent' as const, content: '' },
];
const show = (onReport?: (answer: string, reason: 'harmful' | 'wrong') => Promise<void>) =>
  renderApp(<TurnList turns={turns} live={null} hrefFor={(id) => `#${id}`} onOpenDoc={() => undefined} onReport={onReport} />);

describe('reporting an answer', () => {
  it('sends the answer and the reason, and says it arrived', async () => {
    const onReport = vi.fn().mockResolvedValue(undefined);
    show(onReport);
    // One flag: neither the question nor an empty answer has something to report.
    await userEvent.click(screen.getByRole('button', { name: 'Report' }));
    expect(onReport).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'It is offensive or harmful' }));
    expect(onReport).toHaveBeenCalledExactlyOnceWith('Cubre 12 meses.', 'harmful');
    expect(await screen.findByText('Thank you, we received your report.')).toBeInTheDocument();
    expect(screen.queryByRole('group')).toBeNull();
  });

  it('keeps the question open when it could not be sent, and can be cancelled', async () => {
    show(vi.fn().mockRejectedValueOnce(new ApiError(0, 'network')).mockRejectedValueOnce(new ApiError(429, 'rate_limited')));
    await userEvent.click(screen.getByRole('button', { name: 'Report' }));
    await userEvent.click(screen.getByRole('button', { name: 'It has wrong information' }));
    expect(await screen.findByText('The report could not be sent. Try again.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'It has wrong information' }));
    expect(await screen.findByText('You have sent many reports. Try again later.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('group')).toBeNull());
  });

  it('is not offered where nobody would receive it (the public chat)', () => {
    show();
    expect(screen.queryByRole('button', { name: 'Report' })).toBeNull();
  });
});
