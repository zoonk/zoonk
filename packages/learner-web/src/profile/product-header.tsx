import { type BrandProduct } from "@zoonk/core/brands/directory/contract";
import { ProductMark } from "@zoonk/ui/components/company-mark";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { ProfileLink } from "./profile-facts";
import { PROFILE_MARK_CLASS, ProfileHeader } from "./profile-header";

function toHost(url: string): string {
  return URL.canParse(url) ? new URL(url).hostname.replace(/^www\./u, "") : url;
}

/** What a product is, with its maker's page about it and its help. */
export function ProductHeader({
  product: { helpUrl, imageUrl, line, name, website },
}: {
  product: Pick<BrandProduct, "helpUrl" | "imageUrl" | "line" | "name" | "website">;
}) {
  const t = useExtracted();

  return (
    <ProfileHeader
      facts={
        <>
          <ProfileLink globe href={website}>
            {toHost(website)}
          </ProfileLink>
          {helpUrl && <ProfileLink href={helpUrl}>{t("Help")}</ProfileLink>}
        </>
      }
      line={line}
      mark={
        <ProductMark
          className={cn(PROFILE_MARK_CLASS, "rounded-xl sm:rounded-2xl")}
          image={imageUrl}
          name={name}
        />
      }
      name={name}
    />
  );
}
