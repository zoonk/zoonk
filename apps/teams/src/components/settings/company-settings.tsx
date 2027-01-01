"use client";

import { ChangeFact } from "@/components/company/change-fact";
import { type FactId } from "@/components/company/fact-sheets";
import { getPlaceName } from "@/components/company/fact-words";
import { useWorkWords } from "@/components/company/work-words";
import { useChange } from "@/components/use-change";
import { changeCompanyAction, sendLogoAction } from "@/lib/actions/company-actions";
import { type CompanyFacts } from "@zoonk/core/teams/company/company-facts";
import { EditTextDialog } from "@zoonk/learn/_components/edit-text-dialog";
import {
  ListGroup,
  ListRowBody,
  ListRowButton,
  ListRowContent,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { LogoField } from "@zoonk/learner-web/company/logo-field";
import { LOCALE_LABELS } from "@zoonk/utils/locale";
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

function Fact({
  children,
  label,
  onEdit,
}: {
  /** What it is now, or nothing while nobody said. */
  children?: React.ReactNode;
  label: string;
  onEdit: () => void;
}) {
  return (
    <ListRowButton onClick={onEdit}>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle>{label}</ListRowTitle>
        </ListRowContent>
        {children && <ListRowTrailing className="font-sans text-sm">{children}</ListRowTrailing>}
      </ListRowBody>
    </ListRowButton>
  );
}

export function CompanySettings({
  company,
  facts,
  logo,
  ...words
}: Record<WordsId, string[]> & { company: string; facts: CompanyFacts; logo: string | null }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const workWords = useWorkWords();
  const { save } = useChange();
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
    wordsItAvoids: t("Your courses leave these out. Separate them with commas."),
    wordsItUses: t(
      "Such as “guests” for customers. Your courses use them too. Separate them with commas.",
    ),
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
      <ListGroup>
        <Fact
          label={t({
            description: "[item-name] What a company is called.",
            id: "itemName",
            message: "Name",
          })}
          onEdit={() => setEditing("name")}
        >
          {facts.name}
        </Fact>
        <Fact label={t("Color")} onEdit={() => setEditing("color")}>
          {facts.color && (
            <span
              className="ring-foreground/10 block size-5 rounded-full ring-1 ring-inset"
              style={{ backgroundColor: facts.color }}
            />
          )}
        </Fact>
        <Fact label={t("Where you work")} onEdit={() => setEditing("place")}>
          {getPlaceName({ facts, locale })}
        </Fact>
        <Fact
          label={t({
            description: "Setting: the kinds of work at a company, such as shops and forklifts.",
            message: "Kinds of work",
          })}
          onEdit={() => setEditing("work")}
        >
          {facts.work.map((kind) => workWords[kind]).join(", ")}
        </Fact>
        <Fact
          label={t({
            description: "[language-list] Setting: the languages a company's people read.",
            id: "languageList",
            message: "Languages",
          })}
          onEdit={() => setEditing("languages")}
        >
          {facts.languages.map((language) => LOCALE_LABELS[language]).join(", ")}
        </Fact>
        {(["wordsItUses", "wordsItAvoids"] as const).map((id) => (
          <Fact key={id} label={labels[id]} onEdit={() => setWriting(id)}>
            {words[id].join(", ")}
          </Fact>
        ))}
      </ListGroup>
      {editing && (
        <ChangeFact
          company={company}
          fact={editing}
          facts={facts}
          onClose={() => setEditing(null)}
        />
      )}
      {writing && (
        <EditTextDialog
          description={lines[writing]}
          label={labels[writing]}
          maxLength={MAX_WORDS_TEXT}
          multiline
          onClose={() => setWriting(null)}
          onSave={(text) => save(() => changeCompanyAction(company, { [writing]: toWords(text) }))}
          title={labels[writing]}
          value={words[writing].join(", ")}
        />
      )}
    </>
  );
}
