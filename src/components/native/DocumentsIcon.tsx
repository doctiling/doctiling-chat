/** The mobile app's documents icon: a page with two lines. */
export function DocumentsIcon({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" className={className} fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
      <rect x="3.4" y="1.5" width="13.2" height="17" rx="2" />
      <path d="M6.9 8.4h6.2M6.9 12h6.2" />
    </svg>
  );
}
