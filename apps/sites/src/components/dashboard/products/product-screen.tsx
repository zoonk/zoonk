"use client";

import { publishPagePartAction } from "@/lib/dashboard/change-actions";
import { PAGE_LIMITS } from "@zoonk/core/brands/pages/page-limits";
import { type TeamProduct } from "@zoonk/core/brands/products/team-products";
import { TextField } from "@zoonk/editor/changes/text-field";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { PageHeader, PageHeaderContent, PageTitle } from "@zoonk/learn/_components/page";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { ProductMark } from "@zoonk/ui/components/company-mark";
import { useExtracted } from "next-intl";
import { DashboardChildPage } from "../dashboard-page";
import { useDraft } from "../use-draft";
import { usePublish } from "../use-publish";
import { PageLanguages } from "../your-page/page-languages";

const FORM_ID = "product-words";

type Words = { line: string | null };

function clean({ line }: Words): Words {
  return { line: line?.trim() || null };
}

/** What the company's page says of a product, in one language. */
export function ProductScreen({ saved }: { saved: TeamProduct }) {
  const t = useExtracted();
  const { publish, publishing } = usePublish();
  const { language, languages, product } = saved;

  const { edit, isTheirs, keep, ready, set, takeTheirs, words } = useDraft<Words>({
    clean,
    saved: { line: product.line },
  });

  const isChanged = Object.keys(set).length > 0;

  return (
    <DashboardChildPage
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
              onPublished: (kept) => keep(kept.length > 0 ? ["line"] : []),
              save: () =>
                publishPagePartAction({
                  edits: [
                    {
                      id: product.id,
                      model: "ProductWord",
                      set: { [language]: ready },
                      was: { [language]: product.line ? { line: product.line } : null },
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
            placeholder={product.elsewhere ?? undefined}
            theirs={isTheirs("line") && { onTake: () => takeTheirs("line"), words: product.line }}
            value={words.line ?? ""}
          />
        </fieldset>
      </form>
    </DashboardChildPage>
  );
}
