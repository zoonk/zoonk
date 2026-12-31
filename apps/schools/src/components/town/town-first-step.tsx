import { TOWN_AGREEMENT_PATH } from "@/lib/town-paths";
import { type TownStart } from "@zoonk/core/schools/town/town-start";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { ClockIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { CardFrame } from "../today/card-frame";

/** What comes before a town adds a school: somebody signs for its records, and our team calls to check. */
export async function TownFirstStep({ confirmed }: Pick<TownStart, "confirmed">) {
  const t = await getExtracted();

  if (confirmed === "checking") {
    return (
      <p className="flex items-start gap-3 text-sm" role="status">
        <ClockIcon aria-hidden="true" className="text-muted-foreground size-5 shrink-0" />
        {t("We’re calling your office to check. We’ll email you, and then you add your schools.")}
      </p>
    );
  }

  return (
    <CardFrame>
      <h2 className="text-2xl font-semibold tracking-tight text-balance">
        {t("Sign for your town, then add your schools")}
      </h2>
      {/* oxlint-disable-next-line zoonk/main-action-in-bar -- One card of the page. */}
      <LearnLink className={buttonVariants({ size: "xl" })} href={TOWN_AGREEMENT_PATH}>
        {t({
          description: "[button] Opens the agreement somebody signs for a town.",
          message: "Sign",
        })}
      </LearnLink>
    </CardFrame>
  );
}
