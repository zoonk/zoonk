import { getSiteLook } from "@/lib/site";
import { getFoundCompany } from "@zoonk/core/brands/pages/get-found-company";
import { type LiveSite } from "@zoonk/core/brands/sites/get-site";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { CompanyHomeLink } from "@zoonk/learner-web/company/company-home-link";
import { QUIET_ACTION_LINK_CLASS } from "@zoonk/ui/components/quiet-action";
import { StepScreen } from "@zoonk/ui/patterns/company-page/step-screen";
import { DocumentLink } from "@zoonk/ui/patterns/links/pending-link";
import { BRANDS_URL } from "@zoonk/utils/url";
import { getExtracted } from "next-intl/server";
import { IsThisYou, WebsiteArriving } from "./setup/setup-steps";

/**
 * A website we couldn't read. Whoever shows it's theirs tells us about the company in its place;
 * anyone else's words would speak in the company's name.
 */
async function Unreadable({ mark, website }: { mark: React.ReactNode; website: string }) {
  const t = await getExtracted();

  return (
    <StepScreen
      actions={
        <>
          <DocumentLink className={QUIET_ACTION_LINK_CLASS} href={BRANDS_URL}>
            {t("Try another website")}
          </DocumentLink>
          <EnterLink className="grow lg:grow-0" href="/claim" size="lg">
            {t("Show it’s your website")}
          </EnterLink>
        </>
      }
      mark={mark}
      title={t({
        description:
          "Title when we couldn't read a company's website to make its page. {website} is like “acme.com”.",
        message: "We couldn’t read {website}",
        values: { website },
      })}
    >
      <p className="text-muted-foreground text-base text-pretty">
        {t({
          description:
            "Under “We couldn’t read acme.com”: once someone shows the website is theirs, a sentence or a file is enough to make the company's page.",
          message:
            "Once you’ve shown it’s yours, one sentence or a file is enough to make your page.",
        })}
      </p>
    </StepScreen>
  );
}

/** A company whose website was just typed, or one that needs something from us or from it first. */
export async function UnclaimedState({ site }: { site: LiveSite }) {
  const t = await getExtracted();
  const website = site.website ?? site.name;
  const mark = <CompanyHomeLink />;

  switch (site.state) {
    case "found": {
      const [found, look] = await Promise.all([
        getFoundCompany(site.organizationId),
        getSiteLook(site),
      ]);

      return <IsThisYou color={site.color} found={found} look={look} />;
    }
    // Only a claimed page is ever a draft, and one that's ready is drawn as itself.
    case "draft":
    case "reading":
    case "ready":
      return <WebsiteArriving progress={site.state} website={website} />;
    case "unreadable":
      return <Unreadable mark={mark} website={website} />;
    case "needsProof":
      return (
        <StepScreen
          actions={
            <EnterLink className="grow lg:grow-0" href="/claim" size="lg">
              {t("Show it’s your website")}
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
