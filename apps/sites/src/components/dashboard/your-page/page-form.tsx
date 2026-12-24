"use client";

import { publishPageAction } from "@/lib/dashboard/change-actions";
import { changeLogoAction } from "@/lib/dashboard/page-actions";
import { type EditableBrandPage } from "@zoonk/core/brands/pages/get-brand-page";
import { PAGE_LIMITS } from "@zoonk/core/brands/pages/page-limits";
import { TextField } from "@zoonk/editor/changes/text-field";
import { TheirChange } from "@zoonk/editor/changes/their-change";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { LogoField } from "@zoonk/learn/company/logo-field";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { PagePreview } from "../page-preview";
import { useDraft } from "../use-draft";
import { usePublish } from "../use-publish";
import { ColorField } from "./color-field";
import { PageLanguages } from "./page-languages";

type Words = { color: string | null; example: string; name: string; question: string };

function clean({ color, example, name, question }: Words): Words {
  return { color, example: example.trim(), name: name.trim(), question: question.trim() };
}

/** The company's page in small beside what makes it, which changes it as the person types. */
export function PageForm({
  canManage,
  company,
  languages,
  page,
}: Pick<EditableBrandPage, "company" | "languages"> & {
  /** Its name, logo and color are an admin's. */
  canManage: boolean;
  page: NonNullable<EditableBrandPage["page"]>;
}) {
  const t = useExtracted();
  const { publish, publishing } = usePublish();

  const { edit, isTheirs, keep, set, takeTheirs, was, words } = useDraft<Words>({
    clean,
    saved: {
      color: company.color,
      example: page.example,
      name: company.name,
      question: page.question,
    },
  });

  const isChanged = Object.keys(set).length > 0;
  const isComplete = [words.example, words.name, words.question].every((word) => word.trim());

  const toTheirs = (field: keyof Words, saved: string) =>
    isTheirs(field) && { onTake: () => takeTheirs(field), words: saved };

  return (
    <div className="grid items-start gap-12 lg:grid-cols-[20rem_minmax(0,1fr)]">
      <form
        className="flex min-w-0 flex-col gap-7"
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
            languages={languages}
            path="/dashboard/settings/page"
          />
          <TextField
            label={t({
              description:
                "The question a company's page asks its visitors, such as “What do you want to do with Marlowick?”.",
              message: "Your page’s question",
            })}
            maxLength={PAGE_LIMITS.question}
            onChange={(question) => edit({ question })}
            theirs={toTheirs("question", page.question)}
            value={words.question}
          />
          <TextField
            label={t("Example answer")}
            maxLength={PAGE_LIMITS.line}
            onChange={(example) => edit({ example })}
            theirs={toTheirs("example", page.example)}
            value={words.example}
          />
        </fieldset>
        {page.explorer && (
          <ListGroup>
            <ListRowLink href={`/dashboard/settings/page/piece?language=${page.language}`}>
              <ListRowContent>
                <ListRowTitle>{t("Something to play with")}</ListRowTitle>
                <ListRowDescription>{page.explorer.title}</ListRowDescription>
              </ListRowContent>
            </ListRowLink>
          </ListGroup>
        )}
        <Button
          busy={publishing}
          className="self-start"
          disabled={!isChanged || !isComplete}
          size="lg"
          type="submit"
        >
          {t({ description: "Puts an edit live on a company's page.", message: "Publish" })}
        </Button>
      </form>
      <div className="bg-muted hidden rounded-2xl p-8 lg:block">
        <PagePreview {...words} logo={company.logo} />
      </div>
    </div>
  );
}
