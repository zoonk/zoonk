/**
 * An address that has to wrap breaks before its "@", not at a hyphen or dot inside it. PostHog
 * leaves `ph-no-capture` out of replays and events, since its email mask can't see a split address.
 */
export function EmailAddress({ children }: { children: string }) {
  const at = Math.max(children.lastIndexOf("@"), 0);

  return (
    <span className="ph-no-capture wrap-anywhere">
      <span className="inline-block">{children.slice(0, at)}</span>
      <wbr />
      <span className="inline-block">{children.slice(at)}</span>
    </span>
  );
}
