"use client";

import { publishPageAction } from "@/lib/dashboard/change-actions";
import { type EditableBrandPage } from "@zoonk/core/brands/pages/get-brand-page";
import { PAGE_LIMITS } from "@zoonk/core/brands/pages/page-limits";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { PagePreview } from "../page-preview";
import { TextField } from "../text-field";
import { usePublish } from "../use-publish";
import { ColorField } from "./color-field";
import { LogoField } from "./logo-field";
import { PageLanguages } from "./page-languages";

type Words = { color: string | null; example: string; name: string; question: string };

/** Only what differs from what's live, so nobody else's edit is written over. */
function findEdits(words: Words, saved: Words): Partial<Words> {
  return {
    ...(words.color !== saved.color && { color: words.color }),
    ...(words.example.trim() !== saved.example && { example: words.example.trim() }),
    ...(words.name.trim() !== saved.name && { name: words.name.trim() }),
    ...(words.question.trim() !== saved.question && { question: words.question.trim() }),
  };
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
  const [draft, setDraft] = useState<Partial<Words>>({});

  const saved: Words = {
    color: company.color,
    example: page.example,
    name: company.name,
    question: page.question,
  };

  const words = { ...saved, ...draft };
  const edits = findEdits(words, saved);
  const isChanged = Object.keys(edits).length > 0;
  const isComplete = [words.example, words.name, words.question].every((word) => word.trim());
  const edit = (change: Partial<Words>) => setDraft((current) => ({ ...current, ...change }));

  return (
    <div className="grid items-start gap-12 lg:grid-cols-[20rem_minmax(0,1fr)]">
      <form
        className="flex min-w-0 flex-col gap-7"
        onSubmit={(event) => {
          event.preventDefault();

          if (isChanged && isComplete) {
            publish({
              message: t("Your page is updated"),
              onPublished: () => setDraft({}),
              save: () => publishPageAction({ ...edits, language: page.language }),
            });
          }
        }}
      >
        {canManage && (
          <>
            <LogoField color={words.color} logo={company.logo} name={words.name} />
            {!company.logo && (
              <ColorField onChange={(color) => edit({ color })} value={words.color} />
            )}
            <TextField
              label={t({ description: "A company's name.", message: "Name" })}
              maxLength={PAGE_LIMITS.label}
              onChange={(name) => edit({ name })}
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
          label={t("Your question")}
          maxLength={PAGE_LIMITS.question}
          onChange={(question) => edit({ question })}
          value={words.question}
        />
        <TextField
          label={t("Example answer")}
          maxLength={PAGE_LIMITS.line}
          onChange={(example) => edit({ example })}
          value={words.example}
        />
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
