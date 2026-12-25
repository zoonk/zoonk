/* oxlint-disable nextjs/no-img-element -- Our own small copy of a logo, already the size it's drawn at. */

import { firstCharacter } from "@zoonk/ui/lib/first-character";

/** A company's logo, or its first letter when we have none. */
export function CompanyLogo({ logo, name }: { logo: string | null; name: string }) {
  return logo ? (
    <img alt="" className="bg-muted size-9 shrink-0 rounded-lg object-contain" src={logo} />
  ) : (
    <span
      aria-hidden="true"
      className="bg-muted text-muted-foreground grid size-9 shrink-0 place-items-center rounded-lg text-sm font-semibold uppercase"
    >
      {firstCharacter(name)}
    </span>
  );
}
