import { TriangleAlert } from 'lucide-react';
import { Button } from '@doctiling/ui/atoms/button';
import { useLanguage } from '../../i18n/use-language';

/** Page numbers as a person reads them: «2, 5–9». */
export function pageRanges(pages: number[]): string {
  const runs: [number, number][] = [];
  for (const p of [...new Set(pages)].sort((a, b) => a - b)) {
    const last = runs.at(-1);
    if (last && p === last[1] + 1) last[1] = p;
    else runs.push([p, p]);
  }
  return runs.map(([a, b]) => (a === b ? `${a}` : b === a + 1 ? `${a}, ${b}` : `${a}–${b}`)).join(', ');
}

type Props = { name: string; pages: number[]; onCreate: () => void; onSkip: () => void };

// A wrong figure is a wrong decision (owner 2026-12-16): what may be misread is said before the document exists.
export function DoubtfulReading({ name, pages, onCreate, onSkip }: Props) {
  const { t } = useLanguage();
  return (
    <div className="space-y-3" role="alert" data-testid="doubtful-reading">
      <div className="flex gap-3 rounded-lg border border-border bg-muted px-3 py-3">
        <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0 text-destructive" strokeWidth={1.75} aria-hidden="true" />
        <div className="min-w-0">
          <h3 className="break-words font-display text-base font-semibold">{t('newDocument.doubtful.heading', { name })}</h3>
          <p className="text-sm text-muted-foreground">{t('newDocument.doubtful.body', { pages: pageRanges(pages) })}</p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" size="lg" onClick={onSkip}>
          {t('newDocument.doubtful.skip')}
        </Button>
        <Button size="lg" onClick={onCreate}>
          {t('newDocument.doubtful.create')}
        </Button>
      </div>
    </div>
  );
}
