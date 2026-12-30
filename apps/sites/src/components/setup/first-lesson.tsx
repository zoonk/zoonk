import { toCompany } from "@/lib/site";
import { DASHBOARD_PATHS } from "@zoonk/core/brands/sites/dashboard-paths";
import { type LiveSite, getSitePage } from "@zoonk/core/brands/sites/get-site";
import { listSiteProducts } from "@zoonk/core/brands/sites/site-content";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { buttonVariants } from "@zoonk/ui/components/button";
import { CompanyMark, ProductMark } from "@zoonk/ui/components/company-mark";
import { CompanyCard } from "@zoonk/ui/patterns/company-page/company-card";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { PencilIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { Arrives } from "../arrives";
import { SetupScreen } from "./setup-screen";

/** What it sells, by the picture its website shows each with. */
async function Products({
  language,
  products,
}: {
  language: SupportedLocale;
  products: Awaited<ReturnType<typeof listSiteProducts>>;
}) {
  const t = await getExtracted();

  return (
    <PageSection>
      <PageSectionTitle>
        {t({
          description: "Title over the names of a company's products and services.",
          message: "What you sell",
        })}
      </PageSectionTitle>
      <ListGroup>
        {products.map(({ id, imageUrl, line, name }) => (
          <ListRowLink href={`/dashboard/products/${id}`} key={id}>
            <ListRowLeading>
              <ProductMark className="size-14" image={imageUrl} name={name} />
            </ListRowLeading>
            <ListRowContent>
              <ListRowTitle className="wrap-anywhere">{name}</ListRowTitle>
              {line && <ListRowDescription lang={language}>{line}</ListRowDescription>}
            </ListRowContent>
          </ListRowLink>
        ))}
      </ListGroup>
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
  const place = { language, organizationId: site.organizationId };

  const [t, page, products] = await Promise.all([
    getExtracted(),
    getSitePage(place),
    listSiteProducts(place),
  ]);

  return (
    <SetupScreen
      actions={
        <>
          <Link className={buttonVariants({ size: "lg", variant: "ghost" })} href="/">
            {t({
              description:
                "Skips making a first lesson now, and opens the company's own page, which only its team sees.",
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

        {products.length > 0 && <Products language={language} products={products} />}
      </Arrives>
    </SetupScreen>
  );
}
