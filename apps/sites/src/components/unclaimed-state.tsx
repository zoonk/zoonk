import { toCompany } from "@/lib/site";
import { type LiveSite } from "@zoonk/core/brands/sites/get-site";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { CompanyMark } from "@zoonk/learn/company/company-mark";
import { StepScreen } from "@zoonk/learn/company/step-screen";
import { CompanyHomeLink } from "@zoonk/learner-web/company/company-home-link";
import { getExtracted } from "next-intl/server";
import { DescribePage } from "./describe-page";
import { PageArriving } from "./page-arriving";

/** A page on its way, or one that needs something from the company before it can be made. */
export async function UnclaimedState({ site }: { site: LiveSite }) {
  const t = await getExtracted();
  const website = site.website ?? site.name;
  const mark = <CompanyHomeLink />;

  switch (site.state) {
    case "reading":
    case "ready":
      return (
        <PageArriving
          mark={<CompanyMark className="size-20" {...toCompany(site)} />}
          siteRead={site.siteRead}
          website={website}
        />
      );
    case "unreadable":
      return (
        <StepScreen
          mark={mark}
          title={t({
            description:
              "Title when we couldn't read a company's website to make its page. {website} is like “acme.com”.",
            message: "We couldn’t read {website}",
            values: { website },
          })}
        >
          <DescribePage />
        </StepScreen>
      );
    case "needsProof":
      return (
        <StepScreen
          actions={
            <EnterLink className="grow lg:grow-0" href="/claim" size="lg">
              {t("Show it’s yours")}
            </EnterLink>
          }
          mark={mark}
          title={t({
            description:
              "Title for a website, such as a government's or a person's own, whose page we make only once whoever runs it says so. {website} is like “acme.com”.",
            message: "Only the owner of {website} can make its page",
            values: { website },
          })}
        />
      );
    case "refused":
      return (
        <StepScreen
          mark={mark}
          title={t({
            description:
              "Title when we don't make pages for this kind of website. {website} is like “acme.com”.",
            message: "We can’t make a page for {website}",
            values: { website },
          })}
        />
      );
    default:
      return site.state satisfies never;
  }
}
