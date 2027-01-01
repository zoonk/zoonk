import { LawFinder } from "@/components/laws/finder/law-finder";
import { SitePage } from "@/components/site-page";
import { getPageMetadata } from "@/lib/page-metadata";
import { type BillCurrency } from "@zoonk/company-prices/bill-currencies";
import { em } from "@zoonk/ui/components/poster-field";
import { type Metadata } from "next";
import { useExtracted } from "next-intl";
import { getExtracted } from "next-intl/server";

export async function getRequiredMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return getPageMetadata({
    description: t({
      description: "The page that lists the laws on training at work, in search results.",
      message:
        "The training laws of Brazil, the United States, Europe and the United Kingdom: who each is for, how often and what to keep, with a link to every law.",
    }),
    href: "/required",
    title: t({
      description:
        "In the site's menu and in search results: the training a law asks a company to give its people.",
      message: "Mandatory training",
    }),
  });
}

export function RequiredPage({ currency }: { currency: BillCurrency }) {
  const t = useExtracted();

  return (
    <SitePage currency={currency} path="/required" tone="mint">
      <LawFinder
        currency={currency}
        lead={t({
          description:
            "Under “Training laws, in plain words.”, over a place and kinds of work to pick.",
          message: "Zoonk read them for you. Pick where you are and what you do.",
        })}
        title={t.rich({
          description:
            "On the teams' site, over a list of the trainings laws ask for. <em> marks the part on its own line.",
          message: "Training laws, <em>in plain words.</em>",
          values: { em },
        })}
      />
    </SitePage>
  );
}
