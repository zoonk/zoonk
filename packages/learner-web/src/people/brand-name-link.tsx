import { type ProfileBrand } from "@zoonk/core/people/public/contract";
import { PersonLink } from "./person-link";

/** Where someone worked, once something proved it there. */
export function BrandNameLink({ brand, name }: { brand: ProfileBrand; name: string }) {
  return (
    <PersonLink
      className="hit-area focus-visible:ring-ring/50 relative rounded-sm outline-none hover:underline focus-visible:ring-[3px]"
      href={`/b/${brand.slug}`}
    >
      {name}
    </PersonLink>
  );
}
