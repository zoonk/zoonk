"use client";

import { publishPagePartAction } from "@/lib/dashboard/change-actions";
import { PAGE_LIMITS } from "@zoonk/core/brands/pages/page-limits";
import { type TeamProduct } from "@zoonk/core/brands/products/team-products";
import { TextField } from "@zoonk/editor/changes/text-field";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { PageHeader, PageHeaderContent, PageTitle } from "@zoonk/learn/_components/page";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { ProductMark } from "@zoonk/ui/components/company-mark";
import { useExtracted } from "next-intl";
import { useDraft } from "../use-draft";
import { usePublish } from "../use-publish";
import { PageLanguages } from "../your-page/page-languages";
import { ProductUses } from "./product-uses";

const FORM_ID = "product-words";

type Words = { about: string | null; line: string | null };

function clean({ about, line }: Words): Words {
  return { about: about?.trim() || null, line: line?.trim() || null };
}

/** What a product's own page says of it, and what people do with it, in one language. */
export function ProductScreen({ saved }: { saved: TeamProduct }) {
  const t = useExtracted();
  const { publish, publishing } = usePublish();
  const { language, languages, product, topics, uses } = saved;
  const said: Words = product.words ?? { about: null, line: null };

  const { edit, isTheirs, keep, ready, set, takeTheirs, words } = useDraft<Words>({
    clean,
    saved: said,
  });

  const isChanged = Object.keys(set).length > 0;

  const toTheirs = (field: keyof Words) =>
    isTheirs(field) && { onTake: () => takeTheirs(field), words: said[field] };

  return (
    <PlaceChildPage
      back={{ href: "/dashboard/products", label: t("Products") }}
      bar={
        // There once something is changed, so a page someone only reads asks for nothing.
        isChanged && (
          <BottomBar>
            <BottomBarActions>
              <EnterButton
                busy={publishing}
                className="w-full lg:w-auto"
                disabled={!ready.line}
                form={FORM_ID}
                size="lg"
                type="submit"
              >
                {t({ description: "Puts an edit live on a company's page.", message: "Publish" })}
              </EnterButton>
            </BottomBarActions>
          </BottomBar>
        )
      }
      className="gap-10"
      header={
        <div className="flex flex-col gap-6">
          <PageHeader className="items-center justify-start">
            <ProductMark className="size-14" image={product.imageUrl} name={product.name} />
            <PageHeaderContent>
              <PageTitle className="wrap-anywhere">{product.name}</PageTitle>
            </PageHeaderContent>
          </PageHeader>
          <PageLanguages
            current={language}
            pages={languages.map((code) => ({
              href: `/dashboard/products/${product.id}?language=${code}`,
              language: code,
            }))}
          />
        </div>
      }
      measure="column"
    >
      <form
        id={FORM_ID}
        onSubmit={(event) => {
          event.preventDefault();

          if (isChanged && ready.line && !publishing) {
            publish({
              message: t("Updated"),
              // The page keeps both in one place, so a colleague's change to either keeps both here.
              onPublished: (kept) => keep(kept.length > 0 ? ["about", "line"] : []),
              save: () =>
                publishPagePartAction({
                  edits: [
                    {
                      id: product.id,
                      model: "ProductWord",
                      set: { [language]: ready },
                      was: { [language]: product.words },
                    },
                  ],
                }),
            });
          }
        }}
      >
        <fieldset className="flex flex-col gap-7" disabled={publishing}>
          <TextField
            isLong
            label={t("Line under its name")}
            maxLength={PAGE_LIMITS.line}
            onChange={(line) => edit({ line })}
            placeholder={product.elsewhere?.line}
            theirs={toTheirs("line")}
            value={words.line ?? ""}
          />
          <TextField
            isLong
            label={t({
              description: "A short text on a product's page that says what the product is.",
              message: "What it is",
            })}
            maxLength={PAGE_LIMITS.about}
            onChange={(about) => edit({ about })}
            placeholder={product.elsewhere?.about ?? undefined}
            theirs={toTheirs("about")}
            value={words.about ?? ""}
          />
        </fieldset>
      </form>
      <ProductUses language={language} productId={product.id} saved={uses} topics={topics} />
    </PlaceChildPage>
  );
}
