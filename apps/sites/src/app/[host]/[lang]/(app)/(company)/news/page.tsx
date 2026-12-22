import { FollowButton } from "@/components/follow-button";
import { NewsList } from "@/components/news-list";
import { getPublicPageMetadata } from "@/lib/public-page-metadata";
import { getCompanySite, readSitePage } from "@/lib/site";
import { getSiteFollowing } from "@zoonk/core/brands/following/follow-company";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { Page, PageHeader, PageHeaderContent, PageTitle } from "@zoonk/learn/_components/page";
import { PageNotFound } from "@zoonk/learner-web/components/learn/page-not-found";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const [t, site] = await Promise.all([getExtracted(), getCompanySite()]);
  return getPublicPageMetadata({ path: "/news", site, title: t("What’s new") });
}

async function News() {
  const [t, site, following] = await Promise.all([
    getExtracted(),
    getCompanySite(),
    getSiteFollowing(),
  ]);

  const { news } = await readSitePage(site);
  const [newest] = news;

  if (!newest) {
    return <PageNotFound />;
  }

  return (
    <Page>
      <PageHeader>
        <PageHeaderContent>
          <PageTitle>{t("What’s new")}</PageTitle>
        </PageHeaderContent>
        <FollowButton following={following} />
      </PageHeader>
      <NewsList highlight news={news} />
      <BottomBar>
        <BottomBarActions>
          <EnterLink
            className="w-full lg:w-auto"
            href={`/products/${newest.product.slug}`}
            size="lg"
          >
            {t({
              description:
                "Opens the newest thing a company released, from its list of what's new.",
              message: "Try the newest",
            })}
          </EnterLink>
        </BottomBarActions>
      </BottomBar>
    </Page>
  );
}

export default function NewsPage() {
  return (
    <Suspense>
      <News />
    </Suspense>
  );
}
