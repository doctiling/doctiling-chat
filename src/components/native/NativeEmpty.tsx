import { BrandMark } from '../BrandMark';
import { useLanguage } from '../../i18n/use-language';

/** The mobile app's empty chat: what to ask, one tap away. */
export function NativeEmpty({ onAsk }: { onAsk: (question: string) => void }) {
  const { t } = useLanguage();
  return (
    <div className="m-auto flex w-full flex-col items-center gap-4 px-10 py-6 text-center" data-testid="native-empty">
      <BrandMark className="h-16 w-16" />
      <h2 className="font-display text-xl font-semibold leading-7">{t('conversation.starters.heading')}</h2>
      <p className="max-w-[320px] text-sm leading-[21px] text-muted-foreground">{t('conversation.starters.body')}</p>
      <div className="flex flex-col gap-2 self-stretch pt-2">
        {(['about', 'topics', 'begin'] as const).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => onAsk(t(`conversation.starters.${key}`))}
            className="native-line min-h-[48px] rounded-2xl px-4 py-2 text-left text-base font-medium leading-[22px] active:bg-muted"
          >
            {t(`conversation.starters.${key}`)}
          </button>
        ))}
      </div>
    </div>
  );
}
