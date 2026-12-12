export default function Logo({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="8" cy="22" r="5" fill="#e6f5c8" stroke="#00463c" strokeWidth="1" />
      <circle cx="24" cy="22" r="5" fill="#ff6f59" />
      <circle cx="16" cy="8" r="5" fill="#e6f5c8" stroke="#00463c" strokeWidth="1" />
      <path d="M8 22L16 8L24 22Z" fill="none" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}
