import { buttonVariants } from "@zoonk/ui/components/button";
import { BRANDS_URL } from "@zoonk/utils/url";
import { getExtracted } from "next-intl/server";

/** To the site where a company takes its page over, which is another document. */
export async function ClaimLink() {
  const t = await getExtracted();

  return (
    <a className={buttonVariants({ variant: "outline" })} href={BRANDS_URL}>
      {t({
        description: "On the page of a company nobody runs yet, to someone who works there.",
        message: "Claim this page",
      })}
    </a>
  );
}
