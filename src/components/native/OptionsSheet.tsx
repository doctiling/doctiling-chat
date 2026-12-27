import * as React from 'react';
import { IconButton } from '../IconButton';
import { Sheet } from '../Sheet';
import { useLanguage } from '../../i18n/use-language';

type Props = {
  onNewDocument: () => void;
  canCreate: boolean;
  /** Why a document cannot be created here. */
  reason: string;
  onMention: () => void;
  onClear: () => void;
  canClear: boolean;
};

/** The + of the mobile app's composer: everything that is not writing, behind one button. */
export function OptionsSheet({ onNewDocument, canCreate, reason, onMention, onClear, canClear }: Props) {
  const { t } = useLanguage();
  const [open, setOpen] = React.useState(false);
  // Run once the sheet has let go of the focus, or closing it would take the keyboard away again.
  const next = React.useRef<(() => void) | null>(null);
  const choose = (action: () => void) => () => {
    next.current = action;
    setOpen(false);
  };
  const item = (key: string, name: string, hint: string, action: () => void, { disabled = false, danger = false } = {}) => (
    <li key={key}>
      <button
        type="button"
        data-testid={`option-${key}`}
        disabled={disabled}
        onClick={choose(action)}
        className="flex min-h-[44px] w-full flex-col gap-0.5 rounded-lg p-2.5 text-left active:bg-muted disabled:opacity-50"
      >
        <span className={`text-base font-semibold ${danger ? 'text-destructive' : ''}`}>{name}</span>
        <span className="text-sm leading-[18px] text-muted-foreground">{hint}</span>
      </button>
    </li>
  );
  return (
    <>
      <IconButton label={t('conversation.options.title')} tooltip={false} onClick={() => setOpen(true)} data-testid="composer-options">
        <svg viewBox="0 0 16 16" className="!h-4 !w-4" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true">
          <path d="M8 1v14M1 8h14" />
        </svg>
      </IconButton>
      <Sheet
        open={open}
        onOpenChange={setOpen}
        heading={t('conversation.options.title')}
        onCloseAutoFocus={(e) => {
          const action = next.current;
          next.current = null;
          if (!action) return;
          e.preventDefault();
          action();
        }}
      >
        <ul className="-mx-2.5 flex flex-col gap-1">
          {item('document', t('newDocument.open'), canCreate ? t('conversation.options.documentHint') : reason, onNewDocument, { disabled: !canCreate })}
          {item('mention', t('conversation.options.mention'), t('conversation.options.mentionHint'), onMention)}
          {item('clear', t('conversation.clear'), t('conversation.options.clearHint'), onClear, { disabled: !canClear, danger: true })}
        </ul>
      </Sheet>
    </>
  );
}
