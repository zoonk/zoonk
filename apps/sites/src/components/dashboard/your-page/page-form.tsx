"use client";

import { publishPageAction } from "@/lib/dashboard/change-actions";
import { type EditableBrandPage } from "@zoonk/core/brands/pages/get-brand-page";
import { PAGE_LIMITS } from "@zoonk/core/brands/pages/page-limits";
import { TextField } from "@zoonk/editor/changes/text-field";
import { TheirChange } from "@zoonk/editor/changes/their-change";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { PageSectionTitle } from "@zoonk/learn/_components/page";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { PagePreview } from "../page-preview";
import { useDraft } from "../use-draft";
import { usePublish } from "../use-publish";
import { ColorField } from "./color-field";
import { LogoField } from "./logo-field";
import { PageLanguages } from "./page-languages";

type PageWords = { color: string | null; example: string; line: string | null; name: string };

/** The page's own words, and the name of each group of courses by the group's id. */
type Words = PageWords & Record<string, string | null>;

function clean(words: Words): Record<string, string | null> {
  return Object.fromEntries(
    Object.entries(words).map(([field, value]) => [field, value?.trim() ?? null] as const),
  );
}

/** The company's page in small beside what makes it, which changes it as the person types. */
export function PageForm({
  canManage,
  company,
  languages,
  page,
  shelves,
  title,
}: Pick<EditableBrandPage, "company" | "languages" | "shelves"> & {
  /** Its name, logo and color are an admin's. */
  canManage: boolean;
  page: NonNullable<EditableBrandPage["page"]>;
  /** What the page is called, which its company's name makes. */
  title: string;
}) {
  const t = useExtracted();
  const formId = useId();
  const { publish, publishing } = usePublish();

  // The page names its groups once it has two.
  const named = shelves.filter((shelf) => shelf.title !== null && shelves.length > 1);

  const { edit, isTheirs, keep, set, takeTheirs, was, words } = useDraft<Words>({
    clean,
    saved: {
      color: company.color,
      example: page.example,
      line: page.line,
      name: company.name,
      ...Object.fromEntries(named.map((shelf) => [shelf.id, shelf.title])),
    },
  });

  const isChanged = Object.keys(set).length > 0;
  // One the page never had stays empty until it's written; nothing with words can lose them.
  const isComplete = Object.keys(set).every((field) => field === "color" || set[field]);

  const toTheirs = (field: string, saved: string | null) =>
    isTheirs(field) && { onTake: () => takeTheirs(field), words: saved };

  return (
    <>
      <div className="grid items-start gap-12 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <form
          className="flex min-w-0 flex-col gap-7"
          id={formId}
          onSubmit={(event) => {
            event.preventDefault();

            if (isChanged && isComplete && !publishing) {
              publish({
                message: t("Your page is updated"),
                onPublished: keep,
                save: () => publishPageAction({ language: page.language, set, was }),
              });
            }
          }}
        >
          <fieldset className="contents" disabled={publishing}>
            {canManage && (
              <>
                <LogoField color={words.color} logo={company.logo} name={words.name} />
                {!company.logo && (
                  <ColorField onChange={(color) => edit({ color })} value={words.color} />
                )}
                {isTheirs("color") && <TheirChange onTake={() => takeTheirs("color")} />}
                <TextField
                  label={t({
                    description: "[item-name] A company's name.",
                    id: "itemName",
                    message: "Name",
                  })}
                  maxLength={PAGE_LIMITS.label}
                  onChange={(name) => edit({ name })}
                  theirs={toTheirs("name", company.name)}
                  value={words.name}
                />
              </>
            )}
            <PageLanguages
              current={page.language}
              pages={languages.map((language) => ({
                href: `/dashboard/settings/page?language=${language}`,
                language,
              }))}
            />
            <TextField
              isLong
              label={t({
                description:
                  "The line under a company's name on its page, which says what it offers and what people do with it.",
                message: "Line under your name",
              })}
              maxLength={PAGE_LIMITS.line}
              onChange={(line) => edit({ line })}
              theirs={toTheirs("line", page.line)}
              value={words.line ?? ""}
            />
            <TextField
              label={t("Example answer")}
              maxLength={PAGE_LIMITS.line}
              onChange={(example) => edit({ example })}
              theirs={toTheirs("example", page.example)}
              value={words.example}
            />
            {named.length > 0 && (
              <div className="flex flex-col gap-4">
                <PageSectionTitle>
                  {t({
                    description:
                      "Over the names of the groups of courses on a company's page, one for each kind of customer.",
                    message: "Groups of courses",
                  })}
                </PageSectionTitle>
                {named.map((shelf, index) => (
                  <TextField
                    key={shelf.id}
                    label={t("Group {number}", { number: String(index + 1) })}
                    maxLength={PAGE_LIMITS.label}
                    onChange={(name) => edit({ [shelf.id]: name })}
                    theirs={toTheirs(shelf.id, shelf.title)}
                    value={words[shelf.id] ?? ""}
                  />
                ))}
              </div>
            )}
          </fieldset>
        </form>
        <div className="bg-muted hidden rounded-2xl p-8 lg:block">
          <PagePreview
            color={words.color}
            example={words.example}
            line={words.line}
            logo={company.logo}
            name={words.name}
            shelves={shelves.map((shelf) => ({ ...shelf, title: words[shelf.id] ?? shelf.title }))}
            title={title.replace(company.name, words.name)}
          />
        </div>
      </div>
      <BottomBar>
        <BottomBarActions>
          <EnterButton
            busy={publishing}
            disabled={!isChanged || !isComplete}
            form={formId}
            size="lg"
            type="submit"
          >
            {t({ description: "Puts an edit live on a company's page.", message: "Publish" })}
          </EnterButton>
        </BottomBarActions>
      </BottomBar>
    </>
  );
}
