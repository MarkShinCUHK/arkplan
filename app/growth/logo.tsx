/** An L whose foot climbs one step at a time, up to the gold. Drawn with Nano Banana, then set as shapes. */
export function Logo({ size = 24 }: { size?: number }) {
  return <svg viewBox="0 0 330 327" width={size} height={size} aria-hidden="true">
    <path fill="#f6f7fa" d="M0 0h70v264h50v-54h63v-55h147v63h-77v55h-63v54H0z" />
    <circle cx="256" cy="77" r="74" fill="#ff812f" />
    <circle cx="256" cy="77" r="46" fill="none" stroke="#17191e" strokeWidth="13" />
  </svg>;
}
