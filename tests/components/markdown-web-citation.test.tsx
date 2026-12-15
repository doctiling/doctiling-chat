import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { Markdown } from '../../src/components/Markdown';
import { LanguageProvider } from '../../src/i18n/use-language';
import { passageQuote } from '../../src/lib/passage-link';

const ANSWER = 'TRM 3.507 [dolar-colombia.com](https://www.dolar-colombia.com/#:~:text=La%20TRM%20vigente).';

describe('web citations (web spec 103)', () => {
  it('a link to a passage is a chip with the site, opening in a new tab, its hint quoting the passage', () => {
    const { container } = render(
      <LanguageProvider language="es">
        <Markdown markdown={ANSWER} />
      </LanguageProvider>,
    );
    const chip = container.querySelector('a[data-web-citation]') as HTMLAnchorElement;
    expect(chip).toHaveTextContent('dolar-colombia.com');
    expect(chip).toHaveAttribute('target', '_blank');
    expect(chip.getAttribute('aria-label')).toContain('La TRM vigente');
  });

  it('without a language provider the hint is the passage itself', () => {
    const { container } = render(<Markdown markdown={ANSWER} />);
    expect(container.querySelector('a[data-web-citation]')).toHaveAttribute('aria-label', 'La TRM vigente');
  });

  it('a plain external link is not a chip', () => {
    const { container } = render(<Markdown markdown={'[site](https://example.com)'} />);
    expect(container.querySelector('a[data-web-citation]')).toBeNull();
  });

  it('passageQuote reads only passage links', () => {
    expect(passageQuote('https://a.example/#:~:text=uno%20%2D%20dos')).toBe('uno - dos');
    expect(passageQuote('https://a.example/')).toBeNull();
    expect(passageQuote('/es/kb/1')).toBeNull();
    expect(passageQuote('https://a.example/#:~:text=%E0%A4%A')).toBeNull();
  });
});
