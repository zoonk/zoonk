import { readyOrMissing } from "@/lib/dashboard-answer";
import { toCompany } from "@/lib/site";
import { listTeamProducts } from "@zoonk/core/brands/products/team-products";
import { DASHBOARD_PATHS } from "@zoonk/core/brands/sites/dashboard-paths";
import { type LiveSite, getSitePage } from "@zoonk/core/brands/sites/get-site";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { PageSection, PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { buttonVariants } from "@zoonk/ui/components/button";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { CompanyCard } from "@zoonk/ui/patterns/company-page/company-card";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { PencilIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { Arrives } from "../arrives";
import { AddProduct } from "../dashboard/products/add-product";
import { ProductRows } from "../dashboard/products/product-rows";
import { SetupScreen } from "./setup-screen";

/** What it sells, by the picture its website shows each with. Each opens where it's changed. */
async function Products({ language }: { language: SupportedLocale }) {
  const [t, page] = await Promise.all([
    getExtracted(),
    listTeamProducts({ language }).then(readyOrMissing),
  ]);

  const { names, pageId, products } = page;

  return (
    <PageSection>
      <PageSectionHeader>
        <PageSectionTitle>
          {t({
            description: "Title over the names of a company's products and services.",
            message: "What you sell",
          })}
        </PageSectionTitle>
        <AddProduct language={language} names={names} />
      </PageSectionHeader>
      {products.length > 0 && <ProductRows language={language} pageId={pageId} saved={products} />}
    </PageSection>
  );
}

/** What we read of the company, each part opening where it's corrected, and the way to its first lesson. */
export async function FirstLesson({
  canEditCompany,
  language,
  site,
}: {
  /** Its name, logo and color are an admin's. */
  canEditCompany: boolean;
  /** The page's main one, which its words are in. */
  language: SupportedLocale;
  site: LiveSite;
}) {
  const [t, page] = await Promise.all([
    getExtracted(),
    getSitePage({ language, organizationId: site.organizationId }),
  ]);

  return (
    <SetupScreen
      actions={
        <>
          <Link className={buttonVariants({ size: "lg", variant: "ghost" })} href="/">
            {t({
              description:
                "[button] Skips making a first lesson now, and opens the company's own page, which only its team sees.",
              message: "Later",
            })}
          </Link>
          <EnterLink className="grow lg:grow-0" href={DASHBOARD_PATHS.newLesson} size="lg">
            {t({
              description:
                "The button that starts a company's first lesson about its product, made of its own pictures.",
              message: "Make your first lesson",
            })}
          </EnterLink>
        </>
      }
      line={t({
        description:
          "Under “Your page is ready”, for a company's team, before anyone else can open it.",
        message: "Only you see it until you go live.",
      })}
      step="lesson"
      title={t({
        description: "Title over a company's name, logo and what it sells, once its page is made.",
        message: "Your page is ready",
      })}
    >
      <Arrives className="flex flex-col gap-8">
        <CompanyCard
          line={page?.line}
          mark={<CompanyMark className="size-16" {...toCompany(site)} />}
          name={site.name}
        >
          {canEditCompany && (
            <Link
              className={buttonVariants({ size: "sm", variant: "outline" })}
              href={DASHBOARD_PATHS.page}
            >
              <PencilIcon aria-hidden="true" data-icon="inline-start" />
              {t("Edit")}
            </Link>
          )}
        </CompanyCard>

        <Products language={language} />
      </Arrives>
    </SetupScreen>
  );
}
