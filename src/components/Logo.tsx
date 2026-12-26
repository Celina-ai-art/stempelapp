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
      <rect width="40" height="40" rx="11.5" fill="#203A2E" />
      <circle cx="20" cy="22" r="10.5" stroke="#FF6A3D" strokeWidth="3.2" />
      <path
        d="M20 16.2V22L24.1 24.4"
        stroke="#F7F2E7"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="15.6" y="5.8" width="8.8" height="4.6" rx="2.3" fill="#C9F26B" />
      <rect x="29" y="6.8" width="5.4" height="5.4" rx="2" fill="#FF6A3D" />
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
