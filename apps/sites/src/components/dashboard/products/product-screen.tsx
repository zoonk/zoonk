"use client";

import { publishPagePartAction } from "@/lib/dashboard/change-actions";
import { PAGE_LIMITS } from "@zoonk/core/brands/pages/page-limits";
import { type TeamProduct } from "@zoonk/core/brands/products/team-products";
import { TextField } from "@zoonk/editor/changes/text-field";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { useExtracted } from "next-intl";
import { useDraft } from "../use-draft";
import { usePublish } from "../use-publish";
import { PageLanguages } from "../your-page/page-languages";
import { findProductNamed, isProductName } from "./product-named";
import { ProductPicture } from "./product-picture";
import { ProductUses } from "./product-uses";
import { RemoveProduct } from "./remove-product";

const FORM_ID = "product-words";

type Words = { about: string | null; line: string | null; name: string };

function clean({ about, line, name }: Words): Words {
  return { about: about?.trim() || null, line: line?.trim() || null, name: name.trim() };
}

/**
 * A product's picture and name, what its own page says of it and what people do with it, in one
 * language.
 */
export function ProductScreen({ saved }: { saved: TeamProduct }) {
  const t = useExtracted();
  const { publish, publishing } = usePublish();
  const { courseCount, language, languages, names, product, topics, uses } = saved;
  const said: Words = { about: null, line: null, ...product.words, name: product.name };

  const { edit, isTheirs, keep, ready, set, takeTheirs, words } = useDraft<Words>({
    clean,
    saved: said,
  });

  const isChanged = Object.keys(set).length > 0;
  const saysNew = "about" in set || "line" in set;
  const named = findProductNamed({ except: product.id, name: words.name, names });
  const isComplete = !named && isProductName(words.name) && (!saysNew || Boolean(ready.line));

  /** The page keeps a language's two texts in one place, so they go live together. */
  const edits = [
    ...("name" in set
      ? [
          {
            id: product.id,
            model: "Product",
            set: { name: ready.name ?? null },
            was: { name: product.name },
          },
        ]
      : []),
    ...(saysNew
      ? [
          {
            id: product.id,
            model: "ProductWord",
            set: { [language]: { about: ready.about ?? null, line: ready.line ?? null } },
            was: { [language]: product.words },
          },
        ]
      : []),
  ];

  const nameProblem =
    named?.state === "listed"
      ? t("You already have a product with this name.")
      : t("A product you removed has this name.");

  const toTheirs = (field: keyof Words) =>
    isTheirs(field) && { onTake: () => takeTheirs(field), words: said[field] };

  return (
    <PlaceChildPage
      actions={<RemoveProduct courseCount={courseCount} id={product.id} />}
      back={{ href: "/dashboard/products", label: t("Products") }}
      bar={
        // There once something is changed, so a page someone only reads asks for nothing.
        isChanged && (
          <BottomBar>
            <BottomBarActions>
              <EnterButton
                busy={publishing}
                className="w-full lg:w-auto"
                disabled={!isComplete}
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
      measure="column"
      title={<span className="wrap-anywhere">{product.name}</span>}
    >
      <form
        id={FORM_ID}
        onSubmit={(event) => {
          event.preventDefault();

          if (isChanged && isComplete && !publishing) {
            publish({
              message: t("Updated"),
              // A colleague's change to either of a language's texts keeps both here.
              onPublished: (kept) =>
                keep(kept.flatMap((field) => (field === "name" ? [field] : ["about", "line"]))),
              save: () => publishPagePartAction({ edits }),
            });
          }
        }}
      >
        <fieldset className="flex flex-col gap-7" disabled={publishing}>
          <ProductPicture product={product} />
          <TextField
            label={t({
              description: "[item-name] A product's name.",
              id: "itemName",
              message: "Name",
            })}
            maxLength={PAGE_LIMITS.productName}
            onChange={(name) => edit({ name })}
            problem={named && nameProblem}
            theirs={toTheirs("name")}
            value={words.name}
          />
          <PageLanguages
            current={language}
            pages={languages.map((code) => ({
              href: `/dashboard/products/${product.id}?language=${code}`,
              language: code,
            }))}
          />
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
