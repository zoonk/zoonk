import { LOOK_PROPS } from "@zoonk/ui/lib/company-look";

/**
 * A page of the company's own, in the look of its website. The sheet has one address for every
 * company, so the first HTML asks for it before anyone knows whose page this is.
 */
export function CompanyLook({ children }: { children: React.ReactNode }) {
  return (
    <div className="contents" {...LOOK_PROPS}>
      {/* oxlint-disable-next-line next/no-css-tags -- Each company's address answers with its own. */}
      <link href="/look.css" precedence="look" rel="stylesheet" />
      {children}
    </div>
  );
}
