import { BRAND_NAME } from "@zoonk/utils/brand";
import { type ReactNode } from "react";

/** Read once when the server starts, so rendering never depends on the clock. */
const RIGHTS = `© ${new Date().getFullYear()} ${BRAND_NAME}`;

/** The last line of every site's footer. */
export function SiteLegal({ children, label }: { children: ReactNode; label: string }) {
  return (
    <div className="st-legal">
      <p>{RIGHTS}</p>
      <nav aria-label={label}>{children}</nav>
    </div>
  );
}

/** The whole footer of a site with a few pages. */
export function SiteFoot({ children, label }: { children: ReactNode; label: string }) {
  return (
    <div className="st-band">
      <footer className="st-wrap st-foot-line">
        <SiteLegal label={label}>{children}</SiteLegal>
      </footer>
    </div>
  );
}
