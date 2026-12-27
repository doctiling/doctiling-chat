import { useNativeLook } from '../lib/install';

const TILES = ['#2C3D4E', '#798A75', '#B0B7A8', '#BE4037'] as const;

/**
 * The product mark (four tiles), drawn inline so it needs no asset path from the host. Inside the mobile app it is
 * the app's own mark: the same tiles as a briefcase.
 */
export function BrandMark({ className = 'h-7 w-7' }: { className?: string }) {
  const native = useNativeLook();
  return (
    <svg viewBox="0 0 512 512" className={className} aria-hidden="true" data-testid="brand-mark">
      <rect width="512" height="512" rx="112" fill="#EBECEF" />
      {native && <rect x="183" y="93" width="146" height="78" rx="44" fill="none" stroke="#2C3D4E" strokeWidth="26" />}
      {TILES.map((fill, i) =>
        native ? (
          <rect key={fill} x={i % 2 ? 263 : 83} y={i < 2 ? 164 : 299} width="166" height="120" rx="29" fill={fill} />
        ) : (
          <rect key={fill} x={i % 2 ? 269 : 75} y={i < 2 ? 75 : 269} width="168" height="168" rx="30" fill={fill} />
        ),
      )}
    </svg>
  );
}
