import * as React from 'react';
import { BookOpen, FileText, MessageSquare, Quote } from 'lucide-react';
import { WelcomeHero, WelcomeShowcase, type WelcomeSlide } from '@doctiling/ui/molecules/welcome';
import { useRotatingIndex } from '@doctiling/ui/hooks/use-rotating-index';
import { HomeComposer } from '../components/HomeComposer';
import { useLanguage } from '../i18n/use-language';
import type { KnowledgeBaseItem } from '../lib/api';
import { useChat } from '../lib/chat-context';

const ROTATE_MS = 2800;
const STEPS = [
  { key: 'pick', icon: BookOpen },
  { key: 'ask', icon: MessageSquare },
  { key: 'sources', icon: Quote },
  { key: 'create', icon: FileText },
] as const;
const POINTS = ['a', 'b', 'c'] as const;

/**
 * Hero + rotating showcase of the chat home. `stacked` (phone, above the base
 * list) shows the hero only, like the studio home below lg; otherwise the
 * showcase sits beside it from xl.
 */
export function WelcomeIntro({ stacked = false }: { stacked?: boolean }) {
  const { t } = useLanguage();
  const [paused, setPaused] = React.useState(false);
  const [step, setStep] = useRotatingIndex(STEPS.length, ROTATE_MS, paused);
  const slides: WelcomeSlide[] = STEPS.map((s) => ({
    key: s.key,
    icon: s.icon,
    eyebrow: t(`home.steps.${s.key}.eyebrow`),
    title: t(`home.steps.${s.key}.title`),
    body: t(`home.steps.${s.key}.body`),
    points: POINTS.map((p) => t(`home.steps.${s.key}.points.${p}`)),
  }));
  return (
    <div
      data-testid="welcome-intro"
      className={stacked ? 'px-4 pb-6 pt-6' : 'mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 py-[4vh] xl:grid-cols-2 xl:gap-14'}
    >
      {stacked ? (
        // Phone: the lede in a smaller size, the list and the prompt bar matter more on a small screen.
        <WelcomeHero eyebrow={t('home.eyebrow')} heading={t('home.title')}>
          <p className="mt-3 max-w-[46ch] text-sm leading-relaxed text-muted-foreground">{t('home.lede')}</p>
        </WelcomeHero>
      ) : (
        <WelcomeHero eyebrow={t('home.eyebrow')} heading={t('home.title')} lede={t('home.lede')} />
      )}
      {!stacked && <WelcomeShowcase className="hidden xl:block" slides={slides} step={step} onStep={setStep} onPause={setPaused} />}
    </div>
  );
}

/**
 * The chat home (desktop right column, no base open): the studio home's hero,
 * rotating showcase and prompt bar, from the same `@doctiling/ui` pieces.
 */
export function Welcome() {
  const { api } = useChat();
  const [items, setItems] = React.useState<KnowledgeBaseItem[] | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    api
      .knowledgeBases()
      .then((res) => {
        if (!cancelled) setItems(res.items);
      })
      .catch(() => {
        if (!cancelled) setItems([]);
      });
    return () => {
      cancelled = true;
    };
  }, [api]);

  return (
    <section data-testid="desktop-empty" className="flex h-full min-h-0 w-full flex-col">
      <div className="scroll-area px-5 pt-8 md:px-10 xl:px-14">
        <WelcomeIntro />
      </div>
      <div className="px-3 pb-5 pt-2 md:px-10 xl:px-14" data-tour="home-composer">
        <HomeComposer items={items} className="mx-auto max-w-6xl" />
      </div>
    </section>
  );
}
