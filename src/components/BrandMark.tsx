/** The product mark (four tiles), drawn inline so it needs no asset path from the host. */
export function BrandMark({ className = 'h-7 w-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={className} aria-hidden="true" data-testid="brand-mark">
      <rect width="512" height="512" rx="112" fill="#EBECEF" />
      <rect x="75" y="75" width="168" height="168" rx="30" fill="#2C3D4E" />
      <rect x="269" y="75" width="168" height="168" rx="30" fill="#798A75" />
      <rect x="75" y="269" width="168" height="168" rx="30" fill="#B0B7A8" />
      <rect x="269" y="269" width="168" height="168" rx="30" fill="#BE4037" />
    </svg>
  );
}
