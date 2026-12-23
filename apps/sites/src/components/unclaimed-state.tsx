import { getPageProgress } from "@/lib/page-progress";
import { toCompany } from "@/lib/site";
import { getDashboardHref } from "@zoonk/core/brands/sites/dashboard-link";
import { type LiveSite } from "@zoonk/core/brands/sites/get-site";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { StepScreen } from "@zoonk/learn/company/step-screen";
import { CompanyHomeLink } from "@zoonk/learner-web/company/company-home-link";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { buttonVariants } from "@zoonk/ui/components/button";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { cn } from "@zoonk/ui/lib/utils";
import { DocumentLink } from "@zoonk/ui/patterns/links/pending-link";
import { BRANDS_URL } from "@zoonk/utils/url";
import { getExtracted } from "next-intl/server";
import { DescribePage } from "./describe-page";
import { PageArriving } from "./page-arriving";

/**
 * A website we couldn't read. Whoever shows it's theirs tells us about the company in its place;
 * anyone else's words would speak in the company's name.
 */
async function Unreadable({
  mark,
  site,
  website,
}: {
  mark: React.ReactNode;
  site: LiveSite;
  website: string;
}) {
  const t = await getExtracted();

  if (site.claimed) {
    return (await getDashboardHref(site.slug)) ? (
      <StepScreen
        mark={mark}
        title={t({
          description:
            "Title over the box where a company says what it does, because we couldn't read its website.",
          message: "What does {company} do?",
          values: { company: site.name },
        })}
      >
        <DescribePage />
      </StepScreen>
    ) : (
      <StepScreen
        mark={mark}
        title={t({
          description:
            "Title of a company's page that has nothing on it yet. {company} is its name.",
          message: "{company} is getting its page ready",
          values: { company: site.name },
        })}
      />
    );
  }

  return (
    <StepScreen
      actions={
        <>
          <DocumentLink
            className={cn(buttonVariants({ size: "lg", variant: "outline" }), "grow lg:grow-0")}
            href={BRANDS_URL}
          >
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
            "Under “We couldn’t read acme.com”: once someone shows the website is theirs, a sentence or a file is enough to make the page.",
          message:
            "Once you’ve shown it’s your website, one sentence or a file is enough to make the page.",
        })}
      </p>
    </StepScreen>
  );
}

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
          progress={await getPageProgress({ language: await getAppLocale(), site })}
          siteRead={site.siteRead}
          website={website}
        />
      );
    case "unreadable":
      return <Unreadable mark={mark} site={site} website={website} />;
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
