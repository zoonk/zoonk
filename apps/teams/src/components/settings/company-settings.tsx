"use client";

import { FactRows } from "@/components/company/fact-rows";
import { EditFact, type FactId } from "@/components/company/fact-sheets";
import { useChange } from "@/components/use-change";
import { changeCompanyAction, sendLogoAction } from "@/lib/actions/company-actions";
import { type CompanyFacts } from "@zoonk/core/teams/company/company-facts";
import { EditTextDialog } from "@zoonk/learn/_components/edit-text-dialog";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { LogoField } from "@zoonk/learn/company/logo-field";
import { useExtracted } from "next-intl";
import { useState } from "react";

type WordsId = "wordsItAvoids" | "wordsItUses";

const MAX_WORDS_TEXT = 1000;

function toWords(text: string): string[] {
  return [
    ...new Set(
      text
        .split(/[,;\n]/u)
        .map((word) => word.trim())
        .filter(Boolean),
    ),
  ];
}

/** What the company says of itself and how it talks, each saved as it's changed. */
export function CompanySettings({
  company,
  facts,
  logo,
  ...words
}: Record<WordsId, string[]> & { company: string; facts: CompanyFacts; logo: string | null }) {
  const t = useExtracted();
  const { change, pending } = useChange();
  const [editing, setEditing] = useState<FactId | null>(null);
  const [writing, setWriting] = useState<WordsId | null>(null);

  const labels: Record<WordsId, string> = {
    wordsItAvoids: t({
      description: "Setting: words a company's courses avoid.",
      message: "Words we never use",
    }),
    wordsItUses: t({
      description: "Setting: words a company has for its own things.",
      message: "Words we use",
    }),
  };

  const lines: Record<WordsId, string> = {
    wordsItAvoids: t("Your courses leave these out."),
    wordsItUses: t("Such as “guests” for customers. Your courses use them too."),
  };

  return (
    <>
      <LogoField
        color={facts.color}
        logo={logo}
        name={facts.name}
        onChange={async (file) => {
          const sent = await sendLogoAction(company, file);

          if (sent.status === "refused") {
            return sent.reason;
          }

          return sent.status === "ready" ? "saved" : "failed";
        }}
      />
      <FactRows facts={facts} onEdit={setEditing} />
      <PageSection>
        <PageSectionTitle>
          {t({
            description: "Over a company's own words, for its courses.",
            message: "How you talk",
          })}
        </PageSectionTitle>
        <ListGroup>
          {(["wordsItUses", "wordsItAvoids"] as const).map((id) => (
            <ListRowButton key={id} onClick={() => setWriting(id)}>
              <ListRowContent>
                <ListRowTitle>{labels[id]}</ListRowTitle>
                <ListRowDescription>{words[id].join(", ") || lines[id]}</ListRowDescription>
              </ListRowContent>
            </ListRowButton>
          ))}
        </ListGroup>
      </PageSection>
      {editing && (
        <EditFact
          busy={pending}
          fact={editing}
          facts={facts}
          onClose={() => setEditing(null)}
          onSave={(changed) =>
            change(() => changeCompanyAction(company, changed), { onReady: () => setEditing(null) })
          }
        />
      )}
      {writing && (
        <EditTextDialog
          description={t("Separate them with commas.")}
          label={labels[writing]}
          maxLength={MAX_WORDS_TEXT}
          multiline
          onClose={() => setWriting(null)}
          onSave={async (text) => {
            const saved = await changeCompanyAction(company, { [writing]: toWords(text) });
            return saved.status === "ready";
          }}
          title={labels[writing]}
          value={words[writing].join(", ")}
        />
      )}
    </>
  );
}
