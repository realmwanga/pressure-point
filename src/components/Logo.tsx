export function Mark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" fill="none">
      <path d="M3 3h19l7 7v19H3z" fill="currentColor" />
      <circle cx="16" cy="17" r="5.2" fill="var(--logo-hole, #f1efe9)" />
      <path d="M16 9.5v15M8.5 17h15" stroke="var(--accent)" strokeWidth="1.4" />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="logo">
      <Mark />
      <span className="logo-word">
        JP&nbsp;Fehr
      </span>
    </span>
  );
}
