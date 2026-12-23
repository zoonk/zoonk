import { BRANDS_URL } from "@zoonk/utils/url";
import { ChevronRightIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";

/** To the companies' own site, which is another document. */
export async function BrandsSiteLink() {
  const t = await getExtracted();

  return (
    <a className="st-button st-brands-go" href={BRANDS_URL}>
      {t({
        description:
          "Opens Zoonk's site for companies that want a page where their customers learn. “Zoonk” is our name.",
        message: "Zoonk for Brands",
      })}
      <ChevronRightIcon aria-hidden="true" />
    </a>
  );
}
