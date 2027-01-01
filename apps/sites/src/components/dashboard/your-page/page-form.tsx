"use client";

import { publishPageAction } from "@/lib/dashboard/change-actions";
import { changeLogoAction } from "@/lib/dashboard/page-actions";
import { type EditableBrandPage } from "@zoonk/core/brands/pages/get-brand-page";
import { PAGE_LIMITS } from "@zoonk/core/brands/pages/page-limits";
import { TextField } from "@zoonk/editor/changes/text-field";
import { TheirChange } from "@zoonk/editor/changes/their-change";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { LogoField } from "@zoonk/learner-web/company/logo-field";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { PagePreview } from "../page-preview";
import { useDraft } from "../use-draft";
import { usePublish } from "../use-publish";
import { ColorField } from "./color-field";
import { LinksField } from "./links-field";
import { PageLanguages } from "./page-languages";
import { useLinks } from "./use-links";

type Words = { color: string | null; line: string | null; links: string[] | null; name: string };

const trim = (value: string | null) => value?.trim() ?? null;

function clean({ color, line, links, name }: Words) {
  return { color, line: trim(line), links, name: trim(name) };
}

/** The company's page in small beside what makes it, which changes it as the person types. */
export function PageForm({
  canManage,
  company,
  courses,
  languages,
  links: savedLinks,
  page,
  title,
  topics,
}: Pick<EditableBrandPage, "company" | "courses" | "languages" | "links" | "topics"> & {
  /** Its name, logo, color and links are an admin's. */
  canManage: boolean;
  page: NonNullable<EditableBrandPage["page"]>;
  /** What the page is called, which its company's name makes. */
  title: string;
}) {
  const t = useExtracted();
  const formId = useId();
  const { publish, publishing } = usePublish();

  const { edit, isTheirs, keep, set, takeTheirs, was, words } = useDraft<Words>({
    clean,
    saved: { color: company.color, line: page.line, links: savedLinks, name: company.name },
  });

  const links = useLinks({
    links: words.links ?? [],
    onChange: (changed) => edit({ links: changed }),
  });

  const isChanged = Object.keys(set).length > 0 || links.isTyping;
  // One the page never had stays empty until it's written; nothing with words can lose them.
  const isComplete = Object.keys(set).every((field) => field === "color" || set[field]);

  const toTheirs = (field: "line" | "name", saved: string | null) =>
    isTheirs(field) && { onTake: () => takeTheirs(field), words: saved };

  return (
    <>
      <div className="grid items-start gap-12 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <form
          className="flex min-w-0 flex-col gap-7"
          id={formId}
          onSubmit={(event) => {
            event.preventDefault();

            if (!isChanged || !isComplete || publishing) {
              return;
            }

            const added = links.finish();

            if (added) {
              const change = links.isTyping
                ? { set: { ...set, links: added }, was: { ...was, links: savedLinks } }
                : { set, was };

              publish({
                message: t("Your page is updated"),
                onPublished: keep,
                save: () => publishPageAction({ language: page.language, ...change }),
              });
            }
          }}
        >
          <fieldset className="contents" disabled={publishing}>
            {canManage && (
              <>
                <LogoField
                  color={words.color}
                  logo={company.logo}
                  name={words.name}
                  onChange={async (file) => {
                    const { status } = await changeLogoAction(file);
                    return status;
                  }}
                />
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
            {canManage && (
              <LinksField {...links.field}>
                {isTheirs("links") && <TheirChange onTake={() => takeTheirs("links")} />}
              </LinksField>
            )}
          </fieldset>
        </form>
        <div className="bg-muted hidden rounded-2xl p-8 lg:block">
          <PagePreview
            color={words.color}
            courses={courses}
            line={words.line}
            links={words.links ?? []}
            logo={company.logo}
            name={words.name}
            title={title.replace(company.name, words.name)}
            topics={topics}
          />
        </div>
      </div>
      <BottomBar>
        <BottomBarActions>
          <EnterButton
            busy={publishing}
            disabled={!isChanged || !isComplete}
            form={formId}
            type="submit"
          >
            {t({ description: "Puts an edit live on a company's page.", message: "Publish" })}
          </EnterButton>
        </BottomBarActions>
      </BottomBar>
    </>
  );
}
