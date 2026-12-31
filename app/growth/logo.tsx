/** A gold coin with a tipped balance on it: gold on one side, power on the other. public/favicon.svg is the same coin with fewer lines, for 16 pixels. */
export function Logo({ size = 28 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
    <circle cx="16" cy="16" r="15.5" fill="#8f5200" />
    <circle cx="16" cy="16" r="14" fill="#ffc53a" />
    <circle cx="16" cy="16" r="12" stroke="#d98a0c" strokeWidth="1.4" />
    <g stroke="#5e3400" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M16 8.2v15M12.2 23.4h7.6M8.6 13l14.8-3.4" />
    </g>
    <g fill="#5e3400"><path d="M4.9 17.4h7.4a3.7 3.7 0 0 1-7.4 0ZM19.7 14h7.4a3.7 3.7 0 0 1-7.4 0Z" /></g>
    <path d="m8.6 13-2.7 4.4M8.6 13l2.7 4.4M23.4 9.6 20.7 14M23.4 9.6l2.7 4.4" stroke="#5e3400" strokeWidth="1.1" />
  </svg>;
}
