import * as React from 'react';
import { Search, X } from 'lucide-react';

type Props = {
  value: string;
  onValueChange: (value: string) => void;
  placeholder: string;
  clearLabel: string;
  onSubmit?: () => void;
};

/** The mobile app's search field: a soft pill, with its own clear button. */
export function SearchPill({ value, onValueChange, placeholder, clearLabel, onSubmit }: Props) {
  const ref = React.useRef<HTMLInputElement>(null);
  return (
    <div className="flex min-h-[48px] flex-1 items-center gap-2 rounded-full bg-muted pl-4 pr-1">
      <Search className="h-5 w-5 shrink-0 text-muted-foreground" strokeWidth={2.4} aria-hidden="true" />
      <input
        ref={ref}
        type="text"
        inputMode="search"
        enterKeyHint="search"
        value={value}
        onChange={(e) => onValueChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
          e.preventDefault();
          ref.current?.blur();
          onSubmit?.();
        }}
        aria-label={placeholder}
        placeholder={placeholder}
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        className="min-w-0 flex-1 bg-transparent py-2 text-base text-foreground outline-none placeholder:text-muted-foreground"
      />
      {value && (
        <button
          type="button"
          aria-label={clearLabel}
          onClick={() => {
            onValueChange('');
            ref.current?.focus();
          }}
          className="flex h-11 w-11 items-center justify-center text-muted-foreground"
        >
          <X className="h-4 w-4" strokeWidth={2.4} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
