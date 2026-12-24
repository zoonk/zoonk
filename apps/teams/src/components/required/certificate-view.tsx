import { findLawCard } from "@zoonk/core/requirements/requirements";
import { type Certificate } from "@zoonk/core/teams/proof/read-certificate";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { CheckIcon, HistoryIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useLanguageName, useRecordDay } from "./record-words";
import { useStudyTime } from "./use-study-time";

const GROUP = 4;

function strong(words: React.ReactNode) {
  return <strong>{words}</strong>;
}

/** Read out loud and typed in fours: K7F2-91QD-0ABC. */
function spell(code: string): string {
  return (code.match(new RegExp(`.{1,${GROUP}}`, "gu")) ?? []).join("-");
}

/** What this country's law wants printed, and nothing that law didn't ask for. */
function useFacts(certificate: Certificate): { name: string; value: string | null }[] {
  const t = useExtracted();
  const day = useRecordDay();
  const language = useLanguageName();
  const time = useStudyTime();
  const { fields, minutes, passed, taught, technicalLead } = certificate;
  const has = new Set(fields);

  return [
    { name: t("Day"), value: day(certificate.doneOn) },
    {
      name: t({ description: "Label: how long a training takes.", message: "Hours of study" }),
      value: has.has("hours") && minutes !== null ? time(minutes) : null,
    },
    {
      name: t({
        description: "Label of a field: the room or address where a training happened.",
        message: "Taught at",
      }),
      value: has.has("place") || taught.at ? taught.at : null,
    },
    {
      name: t({
        description: "Label of a field: the person who taught a training in a room.",
        message: "Taught by",
      }),
      value: taught.by,
    },
    {
      name: t({
        description:
          "Under the line where a certificate is signed by the professional who answers for the training.",
        message: "Who answers for the training",
      }),
      value: technicalLead && `${technicalLead.name}, ${technicalLead.qualification}`,
    },
    {
      name: t({
        description: "[language-label] Over the language somebody took a training in.",
        message: "Language",
      }),
      value: language(certificate.language) || null,
    },
    {
      name: t({
        description: "[step-kind] Over whether people passed a training's test.",
        id: "trainingTest",
        message: "Test",
      }),
      value: passed
        ? t({ description: "Beside somebody who passed a course's test.", message: "Passed" })
        : null,
    },
    {
      name: t({
        description: "Label on a certificate: the day to take the training again by.",
        message: "Again by",
      }),
      value: day(certificate.validUntil) || null,
    },
  ];
}

function StandingWords({
  certificate: { isCurrent, replacedBy, validUntil },
}: {
  certificate: Certificate;
}) {
  const t = useExtracted();
  const day = useRecordDay();

  if (isCurrent) {
    return t({
      description: "Over a certificate somebody is checking by its code.",
      message: "This certificate is real and still good",
    });
  }

  return replacedBy
    ? t({
        description:
          "Over a certificate that a corrected one took the place of. {code} is its code.",
        message: "This one was corrected. The one that counts is {code}",
        values: { code: spell(replacedBy) },
      })
    : t({
        description: "Over a certificate whose time passed. {day} is a date.",
        message: "This certificate is real, and was good until {day}",
        values: { day: day(validUntil) },
      });
}

/** Whether it's real, whether it's still good, and where the signed one is. */
function Standing({ certificate }: { certificate: Certificate }) {
  const t = useExtracted();
  const { isCurrent, isOnPaper } = certificate;
  const Icon = isCurrent ? CheckIcon : HistoryIcon;

  return (
    <div
      className="flex flex-col items-center gap-1 text-center text-sm print:hidden"
      role="status"
    >
      <span className="flex items-center gap-2 font-medium">
        <Icon aria-hidden="true" className={isCurrent ? "text-success size-4" : "size-4"} />
        <StandingWords certificate={certificate} />
      </span>
      {isOnPaper && (
        <span className="text-muted-foreground">
          {t({
            description:
              "Over a certificate that is signed on paper, as the law there asks. The page is only a picture of the record.",
            message: "The signed one is on paper, at the company.",
          })}
        </span>
      )}
    </div>
  );
}

/** A picture of the proof. The proof itself is the record behind the code. */
export function CertificateView({ certificate }: { certificate: Certificate }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const facts = useFacts(certificate);
  const { cardId, code, company, name, title, topics, version } = certificate;
  const law = cardId ? findLawCard(cardId)?.texts[0]?.name : undefined;
  const taught = topics.map((words) => words[locale] ?? words.en).filter(Boolean);

  return (
    <main className="bg-muted flex min-h-dvh flex-col items-center justify-center gap-6 p-4 sm:p-10 print:min-h-0 print:bg-transparent print:p-0">
      <Standing certificate={certificate} />
      <article className="bg-background flex w-full max-w-[1000px] flex-col justify-between gap-12 rounded-3xl p-7 shadow-xl sm:min-h-[640px] sm:p-14 print:rounded-none print:shadow-none">
        <header className="flex items-start justify-between gap-6">
          <span className="flex min-w-0 items-center gap-3">
            <CompanyMark className="size-10" {...company} />
            <span className="font-semibold">{company.name}</span>
          </span>
          <span className="text-muted-foreground flex shrink-0 flex-col items-end font-mono text-xs leading-5">
            <span>{spell(code)}</span>
            {version !== null && (
              <span>
                {t({
                  description: "On a certificate: which version of a course somebody took.",
                  message: "Version {version}",
                  values: { version: String(version) },
                })}
              </span>
            )}
          </span>
        </header>
        <div className="flex flex-col gap-4">
          <h1 className="text-3xl leading-[1.05] font-semibold tracking-[-0.04em] text-balance sm:text-5xl">
            {name}
          </h1>
          <p className="text-lg sm:text-xl">
            {t.rich({
              description:
                "[finished-course] On a certificate, under somebody's name. {title} is a course, and <strong> makes it bold.",
              message: "finished <strong>{title}</strong>",
              values: { strong, title },
            })}
          </p>
          {(law || taught.length > 0) && (
            <p className="text-muted-foreground max-w-[62ch] text-sm leading-6">
              {[law, ...taught].filter(Boolean).join(". ")}.
            </p>
          )}
        </div>
        <dl className="grid grid-cols-2 gap-6 text-sm sm:grid-cols-4">
          {facts.map(
            (fact) =>
              fact.value && (
                <div className="flex flex-col-reverse justify-end gap-1" key={fact.name}>
                  <dt className="text-muted-foreground text-xs">{fact.name}</dt>
                  <dd className="font-medium">{fact.value}</dd>
                </div>
              ),
          )}
        </dl>
      </article>
    </main>
  );
}
