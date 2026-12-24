import { CompanyPage } from "@/components/company-page";
import { NewsList } from "@/components/news-list";
import { getPublicPageMetadata } from "@/lib/public-page-metadata";
import { getCompanySite, readSitePage, toCompany } from "@/lib/site";
import { getBrandFollow } from "@zoonk/core/brands/following/follow-brand";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { FollowButton } from "@zoonk/learner-web/brands/follow-button";
import { ProfileFollow } from "@zoonk/learner-web/brands/profile-follow";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const [t, site] = await Promise.all([getExtracted(), getCompanySite()]);
  return getPublicPageMetadata({ path: "/news", site, title: t("What’s new") });
}

async function News() {
  const [t, site] = await Promise.all([getExtracted(), getCompanySite()]);

  const [{ news }, follow] = await Promise.all([
    readSitePage(site),
    getBrandFollow({ brandId: site.organizationId }),
  ]);

  const brand = { ...toCompany(site), domain: site.website, id: site.organizationId };
  const [newest] = news;

  if (!newest) {
    notFound();
  }

  return (
    <CompanyPage
      action={
        follow.status === "ready" ? (
          <FollowButton
            brand={brand}
            isFollowing={follow.following}
            needsAgreement={follow.needsAgreement}
          />
        ) : (
          <ProfileFollow brand={brand} />
        )
      }
      bar={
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
      }
      list
      title={t("What’s new")}
    >
      <NewsList highlight news={news} />
    </CompanyPage>
  );
}

export default function NewsPage() {
  return (
    <Suspense>
      <News />
    </Suspense>
  );
}
