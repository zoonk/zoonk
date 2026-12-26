/**
 * What a colleague typed, in whatever language they typed it. Nobody knows which, so it says so instead of passing
 * for the page's own, and a browser or a screen reader works it out. What they read is never told: with no name on
 * it, a language can say who wrote.
 */
export function TheirWords({ children }: { children: string }) {
  return (
    <span lang="" translate="yes">
      {children}
    </span>
  );
}
