import { type ProfileBrand } from "@zoonk/core/people/public/contract";
import { PersonLink } from "./person-link";

export function BrandNameLink({
  brand,
  children,
}: {
  brand: ProfileBrand;
  children: React.ReactNode;
}) {
  return (
    <PersonLink
      className="focus-visible:ring-ring/50 rounded-sm outline-none hover:underline focus-visible:ring-[3px]"
      href={`/b/${brand.slug}`}
    >
      {children}
    </PersonLink>
  );
}
