import { pickSocialLinks } from "@zoonk/utils/social-links";
import { type PageTags } from "../../library/products/page-tags";

/** What a page shows, in the order its website does. */
const MAX_LINKS = 12;

/** A website's own accounts, by the addresses its home page links to. */
export function findSiteAccounts({
  domain,
  tags: { links, siteName },
}: {
  domain: string;
  tags: Pick<PageTags, "links" | "siteName">;
}): string[] {
  const [label = ""] = domain.split(".");
  return pickSocialLinks({ links, names: [label, siteName ?? ""] }).slice(0, MAX_LINKS);
}
