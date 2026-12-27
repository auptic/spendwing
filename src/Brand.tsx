export const wing = "M1 5H39L32 12H8ZM9 15H29L22 22H16ZM17 25H28L20 33Z";
export function Mark({ size = 38 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 38"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d={wing} />
    </svg>
  );
}
export function Brand() {
  return (
    <>
      <Mark />
      Spendwing
    </>
  );
}
