import { HeroGoal } from "@/components/marketing/hero-goal";
import { Cast, Prop } from "@/components/marketing/poster-art";
import { PublicPage } from "@/components/public/public-page";
import { getLocalizedUrl } from "@/lib/metadata/localized-url";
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

/** Goals about the things on the first screen, each learned from whoever makes it. */
async function getBrandGoals() {
  const t = await getExtracted();

  const first = t({
    description:
      "An example goal a visitor could type, shown on a public page after the lead “I want to”. It reads naturally after your language’s own “I want to”: the same verb form as the other example goals, lowercase where your language allows, in the visitor’s own voice (“my” where your language says it, never “your”). It is about a camera, pictured beside the box.",
    message: "take sharper photos",
  });

  const others = [
    t({
      description:
        "An example goal a visitor could type, shown on a public page after the lead “I want to”. It reads naturally after your language’s own “I want to”: the same verb form as the other example goals, lowercase where your language allows, in the visitor’s own voice (“my” where your language says it, never “your”). It is about a pour-over coffee maker, pictured beside the box.",
      message: "brew better coffee",
    }),
    t({
      description:
        "An example goal a visitor could type, shown on a public page after the lead “I want to”. It reads naturally after your language’s own “I want to”: the same verb form as the other example goals, lowercase where your language allows, in the visitor’s own voice (“my” where your language says it, never “your”). It is about a laptop with charts, pictured beside the box.",
      message: "turn my sales into charts",
    }),
    t({
      description:
        "An example goal a visitor could type, shown on a public page after the lead “I want to”. It reads naturally after your language’s own “I want to”: the same verb form as the other example goals, lowercase where your language allows, in the visitor’s own voice (“my” where your language says it, never “your”). It is about a musical instrument, pictured beside the box.",
      message: "play my first song",
    }),
  ];

  return { all: [first, ...others], first };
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
    getBrandGoals(),
  ]);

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
          <HeroGoal example={goals.first} examples={goals.all} />
        </BrandsHero>
      ) : (
        <BrandSearch>
          <BrandsHero>
            <BrandSearchBox />
          </BrandsHero>
          <Field tone="paper">
            {/* Its Markdown is written at release, and a company can leave before the next one. */}
            <div className="st-wrap st-room" data-markdown="skip">
              <BrandList
                brands={brands}
                example={goals.first}
                goalAction={getPathname({ href: "/start", locale: language })}
              />
            </div>
          </Field>
        </BrandSearch>
      )}
    </PublicPage>
  );
}
