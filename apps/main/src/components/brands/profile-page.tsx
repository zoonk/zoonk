import { type BrandSummary } from "@zoonk/core/brands/directory/contract";
import { Page } from "@zoonk/learn/_components/page";
import { LearnPageBar } from "@zoonk/learn/shell/learn-bar";
import { ProfileFollow } from "@zoonk/learner-web/brands/profile-follow";
import { NotFoundPage } from "@zoonk/learner-web/components/errors/not-found-page";
import { LearnNotFound } from "@zoonk/learner-web/frame/learn-not-found";
import { type ProfileTab, ProfileTabs } from "@zoonk/learner-web/profile/profile-tabs";
import { JsonLd, type JsonLdObject } from "@zoonk/ui/components/json-ld";
import { getExtracted } from "next-intl/server";
import { ProfileMenu } from "./profile-menu";

/** A company or a product that isn't here, or isn't anymore, in the frame it was asked for in. */
export async function ProfileNotFound() {
  const t = await getExtracted();

  return (
    <NotFoundPage>
      <LearnNotFound bar={<LearnPageBar back={{ href: "/brands", label: t("Brands") }} />} />
    </NotFoundPage>
  );
}

/**
 * The page of a company or one of its products: the way back and Follow in its bar, who it is, then
 * its views as tabs, which end with its jobs and its people. It stays as someone goes between them.
 */
export async function ProfilePage({
  back,
  brand,
  children,
  header,
  path,
  product,
  site = null,
  structuredData,
  tabs,
}: {
  back: { href: string; label: string };
  brand: BrandSummary;
  children: React.ReactNode;
  header: React.ReactNode;
  /** Its own address, without a language. */
  path: string;
  product?: { id: string; name: string };
  /** The same page on the company's own site, or null for a company nobody claimed. */
  site?: string | null;
  structuredData: JsonLdObject[];
  /** The views only this kind of page has. */
  tabs: readonly ProfileTab[];
}) {
  const t = await getExtracted();
  const { color, domain, id, logo } = brand;
  const { name } = product ?? brand;

  return (
    <>
      <JsonLd items={structuredData} />
      <LearnPageBar back={back} title={name}>
        <ProfileFollow
          brand={{ color, domain, id, logo, name: brand.name }}
          product={product && { id: product.id, name: product.name }}
        />
        <ProfileMenu name={name} path={path} site={site} />
      </LearnPageBar>
      <Page className="gap-6">
        {header}
        <ProfileTabs
          label={name}
          tabs={[
            ...tabs,
            { href: `${path}/jobs`, label: t("Jobs"), segment: "jobs" },
            {
              href: `${path}/people`,
              label: t({
                description:
                  "[profiles] The people who work at a company, each with their own page.",
                id: "profiles",
                message: "People",
              }),
              segment: "people",
            },
          ]}
        />
        {children}
      </Page>
    </>
  );
}
