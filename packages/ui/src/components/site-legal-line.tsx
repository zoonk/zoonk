import { type ReactNode } from "react";

/** A small site's whole footer: whose it is, then its few links. */
export function SiteLegalLine({
  children,
  label,
  owner,
}: {
  children: ReactNode;
  /** Names the links for screen readers. */
  label: string;
  owner: string;
}) {
  return (
    <div className="st-band">
      <footer className="st-wrap st-foot-line">
        <div className="st-legal">
          <p>{owner}</p>
          <nav aria-label={label}>{children}</nav>
        </div>
      </footer>
    </div>
  );
}
