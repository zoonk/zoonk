/**
 * Our own fixed script, run by the browser where the HTML places it: before the first paint, and
 * before React hydrates. The browser's build of a script made from a function is compiled apart
 * from the server's, and only the server's runs, so its text may differ on hydration.
 */
export function InlineScript({ script }: { script: string }) {
  return (
    <script
      // oxlint-disable-next-line react/no-danger -- Every caller passes a script of ours, never content: content goes through JSON-LD or KaTeX's escaping.
      dangerouslySetInnerHTML={{ __html: script }}
      suppressHydrationWarning
    />
  );
}
