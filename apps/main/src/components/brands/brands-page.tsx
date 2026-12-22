import { HeroGoal } from "@/components/marketing/hero-goal";
import { Cast, Prop } from "@/components/marketing/poster-art";
import { PublicPage } from "@/components/public/public-page";
import { getLocalizedUrl } from "@/lib/metadata/localized-url";
import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { itemListJsonLd } from "@/lib/public/structured-data";
import { listBrands } from "@zoonk/core/brands/directory/list-brands";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { JsonLd } from "@zoonk/ui/components/json-ld";
import { Scene } from "@zoonk/ui/components/poster";
import { Field, Headline, em } from "@zoonk/ui/components/poster-field";
import { CenterHero } from "@zoonk/ui/components/poster-hero";
import { getExtracted } from "next-intl/server";
import { type ReactNode } from "react";
import { BrandList, BrandSearch, BrandSearchBox } from "./brand-search";
import { BrandsSiteLink } from "./brands-link";
import "@/components/public/public-site.css";
import "@/components/public/public-catalog.css";

/** Things people use, lying around the box, with Zu looking at them. */
async function BrandsHero({ children }: { children: ReactNode }) {
  const t = await getExtracted();

  return (
    <CenterHero
      behind={
        <Scene height={624} phone={230} width={1440}>
          <Prop eager at={[52, 170, 170, -8]} name="photography" phone={[-14, 40, 100, -8]} />
          <Prop eager at={[1250, 160, 140, 6]} name="music" phone={[314, 44, 80, 6]} />
          <Prop eager at={[160, 418, 140, 0]} name="pour-over-coffee" phone={[88, 118, 84, 0]} />
          <Prop eager at={[1126, 330, 124, -6]} name="laptop-chart" phone={[236, 122, 84, -6]} />
          <Cast at={[1254, 378, 150, 0]} name="zu-wow" phone={[150, 18, 96, 0]} />
        </Scene>
      }
      height={624}
      title={t.rich({
        description:
          "The headline of the page that lists brands: learn to use a thing from the company that makes it. <em> marks the part on its own line.",
        message: "Learn it from <em>who makes it.</em>",
        values: { em },
      })}
      tone="peach"
    >
      {children}
    </CenterHero>
  );
}

/** For a company reading its own list: its page starts on another site. */
async function BrandsClosing() {
  const t = await getExtracted();

  return (
    <Field aria-labelledby="brands-closing" tone="blue">
      <div className="st-wrap st-center st-brands-close">
        <Headline id="brands-closing" size="wide">
          {t.rich({
            description:
              "At the end of the page that lists brands, to a company that makes a product. <em> marks the part on its own line.",
            message: "Make something? <em>Teach people to use it.</em>",
            values: { em },
          })}
        </Headline>
        <BrandsSiteLink />
      </div>
    </Field>
  );
}

/** Brands: what someone uses, found by the company that makes it. */
export async function BrandsPage() {
  const language = await getAppLocale();

  const [t, brands, goals] = await Promise.all([
    getExtracted(),
    listBrands({ language }),
    getExampleGoals(),
  ]);

  const example = goals["learn-anything"];

  return (
    <PublicPage closing={<BrandsClosing />} ownStart pathname="/brands" tone="peach">
      <JsonLd
        items={[
          itemListJsonLd({
            items: brands.map(({ name, slug }) => ({
              name,
              url: getLocalizedUrl({ href: `/b/${slug}`, language }),
            })),
            name: t("Brands"),
            url: getLocalizedUrl({ href: "/brands", language }),
          }),
        ]}
      />

      {brands.length === 0 ? (
        <BrandsHero>
          <HeroGoal example={example} />
        </BrandsHero>
      ) : (
        <BrandSearch>
          <BrandsHero>
            <BrandSearchBox />
          </BrandsHero>
          <Field tone="paper">
            <div className="st-wrap st-room">
              <BrandList
                brands={brands}
                example={example}
                goalAction={getPathname({ href: "/start", locale: language })}
              />
            </div>
          </Field>
        </BrandSearch>
      )}
    </PublicPage>
  );
}
