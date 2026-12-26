export function BrandMark({ size = 38 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className="brand-mark"
    >
      <rect width="40" height="40" rx="12" fill="#D8FF4F" />
      <circle cx="20" cy="22" r="10.5" fill="#121318" />
      <path
        d="M20 16.2V22L24.2 24.4"
        stroke="#F7F5EF"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="15.6" y="5.8" width="8.8" height="4.6" rx="2.3" fill="#2B3BFF" />
      <circle cx="32.5" cy="9.4" r="3.2" fill="#FF5C35" />
    </svg>
  );
}

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <span className={`brand ${compact ? 'brand--compact' : ''}`}>
      <BrandMark size={compact ? 32 : 38} />
      <span className="brand__word">
        stempel<span className="brand__dot">.</span>
      </span>
    </span>
  );
}
