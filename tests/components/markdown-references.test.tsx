import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Markdown } from '../../src/components/Markdown';
import { LanguageProvider } from '../../src/i18n/use-language';

function inChat(markdown: string, onInternalLink?: (href: string) => void) {
  return render(
    <LanguageProvider language="es">
      <Markdown markdown={markdown} onInternalLink={onInternalLink} references />
    </LanguageProvider>,
  );
}

describe('reference chips in an agent answer (web spec 103 FR-011)', () => {
  it('a web passage is a chip with its site, whatever the saved label; the hint quotes the passage', async () => {
    const { container } = inChat('TRM [Dólar TRM Hoy — Menú](https://www.dolar-colombia.com/#:~:text=La%20TRM).');
    const chip = container.querySelector('a[data-reference="web"]') as HTMLAnchorElement;
    expect(chip).toHaveTextContent('dolar-colombia.com');
    expect(chip).toHaveAttribute('target', '_blank');
    await userEvent.tab();
    expect((await screen.findAllByText(/La TRM/)).length).toBeGreaterThan(0);
  });

  it('a document of the base is a chip that opens inside the chat', async () => {
    const open = vi.fn();
    const { container } = inChat('Ver [Manual › #4](/es/chat/kb/k1/d1#block-4).', open);
    const chip = container.querySelector('a[data-reference="doc"]') as HTMLAnchorElement;
    expect(chip).toHaveTextContent('Manual › #4');
    await userEvent.click(chip);
    expect(open).toHaveBeenCalledWith('/es/chat/kb/k1/d1#block-4');
  });

  it('phones, emails, places and videos are chips of their kind; tel: and geo: are kept', () => {
    const { container } = inChat(
      'Llama al [+57 601 555 0101](tel:+576015550101), [pedidos](mailto:p@e.example).\n\nSede: [Oficina](geo:4.65,-74.06) y [Demo](https://youtu.be/abc?t=90).',
    );
    expect([...container.querySelectorAll('a[data-reference]')].map((a) => a.getAttribute('data-reference'))).toEqual(['phone', 'email', 'place', 'video']);
    expect(container.querySelector('a[data-reference="place"]')).toHaveAttribute('href', 'geo:4.65,-74.06');
  });

  it('sources cited together are one group chip; the same site counts once', () => {
    const { container } = inChat('bajó [a](https://dolarhoy.co/#:~:text=a) [b](https://dolarhoy.co/#:~:text=b) [c](https://capitalcolombia.com/#:~:text=c). Fin');
    const group = container.querySelector('[data-reference-group]') as HTMLElement;
    expect(group).toHaveTextContent('dolarhoy.co');
    expect(group).toHaveTextContent('+1');
    expect(container).toHaveTextContent('. Fin');
  });

  it('drops a [web:N] saved before web 0.125.1', () => {
    const { container } = inChat('El Comercio habla de $3.507,07 [web:1].');
    expect(container).toHaveTextContent('El Comercio habla de $3.507,07.');
  });

  it('outside an agent answer a link stays a plain link, and only safe schemes are kept', () => {
    const { container } = render(<Markdown markdown={'[site](https://example.com/#:~:text=x) [x](javascript:alert(1))'} />);
    expect(container.querySelector('a[data-reference]')).toBeNull();
    expect(container.querySelectorAll('a')[1]).toHaveAttribute('href', '#');
  });
});
