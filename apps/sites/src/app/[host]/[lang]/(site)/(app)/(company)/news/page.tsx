import { NewsList } from "@/components/news-list";
import { getPublicPageMetadata } from "@/lib/public-page-metadata";
import { getCompanySite, readSitePage, toCompany } from "@/lib/site";
import { getBrandFollow } from "@zoonk/core/brands/following/follow-brand";
import { type LiveSite } from "@zoonk/core/brands/sites/get-site";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { Page, PageHeader, PageHeaderContent, PageTitle } from "@zoonk/learn/_components/page";
import { FollowButton } from "@zoonk/learner-web/brands/follow-button";
import { ProfileFollow } from "@zoonk/learner-web/brands/profile-follow";
import { PageNotFound } from "@zoonk/learner-web/components/learn/page-not-found";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const [t, site] = await Promise.all([getExtracted(), getCompanySite()]);
  return getPublicPageMetadata({ path: "/news", site, title: t("What’s new") });
}

async function NewsFollow({ site }: { site: LiveSite }) {
  const follow = await getBrandFollow({ brandId: site.organizationId });
  const brand = { ...toCompany(site), domain: site.website, id: site.organizationId };

  return follow.status === "ready" ? (
    <FollowButton
      brand={brand}
      isFollowing={follow.following}
      needsAgreement={follow.needsAgreement}
    />
  ) : (
    <ProfileFollow brand={brand} />
  );
}

async function News() {
  const [t, site] = await Promise.all([getExtracted(), getCompanySite()]);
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
        <Suspense fallback={<Skeleton className="h-9 w-24" />}>
          <NewsFollow site={site} />
        </Suspense>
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
