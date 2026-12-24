import { getPageProgress } from "@/lib/page-progress";
import { readSitePage } from "@/lib/site";
import { type LiveSite } from "@zoonk/core/brands/sites/get-site";
import { type SiteProduct } from "@zoonk/core/brands/sites/site-content";
import { type FormulaModelContent } from "@zoonk/core/library/activities/activity-templates";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { WantLabel } from "@zoonk/learn/company/want-label";
import { ProblemStart } from "@zoonk/learner-web/company/problem-start";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { FormulaModelExplore } from "@zoonk/player/activities/formula-model/formula-model-explore";
import { ProductMark } from "@zoonk/ui/components/company-mark";
import {
  CompanyPageAsk,
  CompanyPageMain,
  CompanyPageTitle,
} from "@zoonk/ui/patterns/company-page/company-page";
import { getExtracted } from "next-intl/server";
import { Arrives } from "./arrives";
import { JobList } from "./job-list";
import { NewsList } from "./news-list";
import { PieceSlot } from "./piece-slot";
import { SitePageFrame } from "./site-page";
import { StarterList } from "./starter-list";

const PIECE_TITLE_ID = "company-piece-title";
const HOME_JOBS = 3;
const HOME_NEWS = 3;
const HOME_PRODUCTS = 6;

/** One real piece to play with before anyone signs up. A page without one goes on to what follows. */
function Piece({ activity, title }: { activity: FormulaModelContent; title: string }) {
  return (
    <section aria-labelledby={PIECE_TITLE_ID} className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold tracking-tight text-balance" id={PIECE_TITLE_ID}>
        {title}
      </h2>
      <FormulaModelExplore content={activity} labelId={PIECE_TITLE_ID} />
    </section>
  );
}

function ProductLink({ product }: { product: SiteProduct }) {
  return (
    <Link
      className="focus-visible:ring-ring/50 press flex flex-col items-center gap-2.5 rounded-xl text-center text-sm font-medium outline-none focus-visible:ring-[3px]"
      href={`/products/${product.slug}`}
    >
      <ProductMark className="size-12" image={product.imageUrl} name={product.name} />
      <span className="max-w-full text-balance wrap-anywhere">{product.name}</span>
    </Link>
  );
}

async function ProductLinks({ products }: { products: readonly SiteProduct[] }) {
  const t = await getExtracted();

  return (
    <nav aria-label={t("Products")}>
      <ul className="flex flex-wrap justify-center gap-y-8">
        {products.map((product) => (
          <li className="basis-1/3 px-2 sm:basis-1/6" key={product.id}>
            <ProductLink product={product} />
          </li>
        ))}
      </ul>
    </nav>
  );
}

/**
 * Every company's page opens on its own question, and nothing else asks for attention: the box, one
 * thing to play with, then what the company makes and what people learn to do with it.
 */
export async function CompanyHome({ site }: { site: LiveSite }) {
  const language = await getAppLocale();

  const [t, { jobs, news, page, products }, progress] = await Promise.all([
    getExtracted(),
    readSitePage(site),
    getPageProgress({ language, site }),
  ]);

  return (
    <SitePageFrame site={site}>
      <CompanyPageMain>
        <Arrives>
          <CompanyPageAsk>
            <CompanyPageTitle>{page?.question ?? site.name}</CompanyPageTitle>
            <ProblemStart companySlug={site.slug} example={page?.example ?? ""} />
          </CompanyPageAsk>
        </Arrives>

        <PieceSlot
          piece={page?.piece && <Piece {...page.piece} />}
          progress={progress}
          writtenAt={page?.writtenAt ?? null}
        >
          {products.length > 0 && site.claimed && (
            <ProductLinks products={products.slice(0, HOME_PRODUCTS)} />
          )}

          {page && page.starters.length > 0 && (
            <PageSection>
              <PageSectionTitle className="text-base">
                <WantLabel />
              </PageSectionTitle>
              <StarterList companySlug={site.slug} starters={page.starters} />
            </PageSection>
          )}

          {jobs.length > 0 && (
            <PageSection>
              <PageSectionTitle className="text-base">{t("Jobs")}</PageSectionTitle>
              <JobList jobs={jobs.slice(0, HOME_JOBS)} />
            </PageSection>
          )}

          {news.length > 0 && site.claimed && (
            <PageSection>
              <PageSectionTitle className="text-base">{t("What’s new")}</PageSectionTitle>
              <NewsList news={news.slice(0, HOME_NEWS)} />
            </PageSection>
          )}
        </PieceSlot>
      </CompanyPageMain>
    </SitePageFrame>
  );
}
