import { SiteLogo } from "@zoonk/ui/components/site-logo";
import { BRAND_NAME } from "@zoonk/utils/brand";
import { type ReactNode } from "react";

/** What's inside one of our sites' home link (`st-home`): the logo, read as our name, and who the site is for. */
export function SiteName({ children }: { children: ReactNode }) {
  return (
    <>
      <span className="st-logo">
        <SiteLogo />
      </span>
      <span>
        <span className="sr-only">{`${BRAND_NAME} `}</span>
        {children}
      </span>
    </>
  );
}
