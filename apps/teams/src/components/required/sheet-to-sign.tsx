import { findCommonText } from "@/lib/laws";
import { readWords } from "@/lib/read-words";
import { findLawCard } from "@zoonk/core/requirements/requirements";
import { type readSheets } from "@zoonk/core/teams/required/read-sheets";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { useLanguageName, useRecordDay } from "./record-words";
import { useStudyTime } from "./use-study-time";

type Sheets = z.output<typeof readSheets.output>;
type Sheet = Sheets["sheets"][number];

function SignLine({ name, role }: { name: string; role: string }) {
  return (
    <div className="flex flex-col gap-1 pt-20">
      <span className="border-foreground border-t pt-2 font-medium">{name}</span>
      <span className="text-muted-foreground text-xs">{role}</span>
    </div>
  );
}

/**
 * A certificate signed on paper. What NR-1 asks in 1.7.1.1 is all here: who, what was taught, for how long, when,
 * where, who taught it and what lets them, and a line for each signature.
 */
function SheetToSign({ sheet, ...training }: { sheet: Sheet } & Omit<Sheets, "sheets">) {
  const t = useExtracted();
  const locale = useAppLocale();
  const day = useRecordDay();
  const language = useLanguageName();
  const time = useStudyTime();
  const { cardId, company, technicalLead, title, topicIds } = training;
  const card = cardId ? findLawCard(cardId) : null;
  const lead = technicalLead && `${technicalLead.name}, ${technicalLead.qualification}`;

  const topics = (card?.asks ?? [])
    .filter(({ id }) => topicIds.includes(id))
    .map(({ words }) => readWords(words, locale));

  const facts = [
    { name: t("Day"), value: day(sheet.day) },
    {
      name: t({ description: "Label: how long a training takes.", message: "Hours of study" }),
      value: sheet.minutes === null ? null : time(sheet.minutes),
    },
    {
      name: t({
        description: "Label of a field: the room or address where a training happened.",
        message: "Taught at",
      }),
      value: sheet.at,
    },
    {
      name: t({
        description: "Label of a field: the person who taught a training in a room.",
        message: "Taught by",
      }),
      value: sheet.by ?? lead,
    },
    {
      name: t({
        description: "[language-label] Over the language somebody took a training in.",
        message: "Language",
      }),
      value: language(sheet.language),
    },
    {
      name: t({
        description: "[step-kind] Over whether people passed a training's test.",
        id: "trainingTest",
        message: "Test",
      }),
      value:
        sheet.passed &&
        t({ description: "Beside somebody who passed a course's test.", message: "Passed" }),
    },
  ];

  return (
    <article className="border-border flex min-h-[70vh] break-after-page flex-col gap-8 rounded-3xl border p-7 sm:p-12 print:min-h-dvh print:border-0 print:p-0">
      <header className="flex items-baseline justify-between gap-6">
        <span className="font-semibold">{company}</span>
        <span className="text-muted-foreground text-xs">{card && findCommonText(card)?.name}</span>
      </header>
      <div className="flex flex-col gap-2">
        <h2 className="text-3xl font-semibold tracking-[-0.03em]">{sheet.name}</h2>
        {sheet.number && <span className="font-mono text-xs">{sheet.number}</span>}
        <p className="text-lg">
          {t({
            description:
              "[finished-course] On a certificate, under somebody's name. {title} is a course.",
            message: "finished {title}",
            values: { title },
          })}
        </p>
      </div>
      <ul className="flex list-disc flex-col gap-1 ps-5 text-sm">
        {topics.map((topic) => (
          <li key={topic}>{topic}</li>
        ))}
      </ul>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-5 text-sm sm:grid-cols-4">
        {facts.map(
          ({ name, value }) =>
            value && (
              <div className="flex flex-col gap-0.5" key={name}>
                <dt className="text-muted-foreground text-xs">{name}</dt>
                <dd className="font-medium">{value}</dd>
              </div>
            ),
        )}
      </dl>
      <div className="mt-auto grid grid-cols-2 gap-x-6">
        <SignLine
          name={sheet.name}
          role={t({
            description: "Under the line where somebody signs their own certificate.",
            message: "Who took the training",
          })}
        />
        <SignLine
          name={lead ?? ""}
          role={t({
            description:
              "Under the line where a certificate is signed by the professional who answers for the training.",
            message: "Who answers for the training",
          })}
        />
      </div>
    </article>
  );
}

export function SheetsToSign({ sheets, ...training }: Sheets) {
  return (
    <div className="flex flex-col gap-10">
      {sheets.map((sheet) => (
        <SheetToSign key={sheet.workId} sheet={sheet} {...training} />
      ))}
    </div>
  );
}
