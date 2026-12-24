import { type InspectorFile } from "@zoonk/core/teams/proof/inspector";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useExtracted, useFormatter } from "next-intl";
import { useLanguageName, useRecordDay } from "./record-words";
import { RecordsTable } from "./records-table";

type Training = InspectorFile["trainings"][number];

/** Who still has it, and who's on leave and why. Nobody is left out of the file by being quiet about them. */
function Missing({ missing }: Pick<Training, "missing">) {
  const t = useExtracted();
  const format = useFormatter();
  const day = useRecordDay();
  const waiting = missing.filter(({ excused }) => !excused);
  const away = missing.filter(({ excused }) => excused);

  if (missing.length === 0) {
    return null;
  }

  return (
    <div className="flex flex-col gap-1 text-sm">
      {waiting.length > 0 && (
        <p>
          <span className="font-medium">
            {t({
              description: "Before the names of people who haven't taken a training.",
              message: "Missing, {count, number}:",
              values: { count: waiting.length },
            })}
          </span>{" "}
          {format.list(waiting.map(({ name }) => name))}
        </p>
      )}
      {away.map(({ excused, name }) => (
        <p key={name}>
          {t({
            description:
              "In proof of training: somebody who hasn't taken it since they're on leave. {why} is the reason, in the company's words.",
            message: "{name}, on leave until {day}. {why}",
            values: { day: day(excused?.until ?? null), name, why: excused?.why ?? "" },
          })}
        </p>
      ))}
    </div>
  );
}

function TrainingProof({ training: { law, missing, records, title } }: { training: Training }) {
  const t = useExtracted();

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold tracking-[-0.01em]">{title}</h2>
        {law && (
          <a className="soft-link text-muted-foreground w-fit text-sm" href={law.url}>
            {law.name}
          </a>
        )}
      </div>
      <Missing missing={missing} />
      {records.length > 0 ? (
        <RecordsTable name={title} records={records} />
      ) : (
        <p className="text-muted-foreground text-sm">
          {t({
            description: "In proof of training, under one nobody took in the years asked for.",
            message: "No records in this time",
          })}
        </p>
      )}
    </section>
  );
}

/** What a record is worth, said once for all of them. */
export function useWhatRecordsShow(): string {
  const t = useExtracted();

  return t({
    description: "Over records of training, for a government inspector.",
    message:
      "Each line says what was kept and how that person was signed in. It shows that the account finished the course, not who was looking at the screen.",
  });
}

/**
 * Everything a company can show about its people's training, whole: who's missing, each record and each word taught.
 * `isWhole` leaves nothing folded, for paper.
 */
export function ProofDocument({
  file,
  isWhole = false,
}: {
  file: InspectorFile;
  isWhole?: boolean;
}) {
  const t = useExtracted();
  const day = useRecordDay();
  const language = useLanguageName();
  const shows = useWhatRecordsShow();
  const { company, from, madeOn, to, trainings, words } = file;

  return (
    <div className="flex flex-col gap-12">
      <header className="flex flex-col gap-2">
        <h1 className="text-title">
          {t({
            description: "Title of proof of training. {company} is a company's name.",
            message: "{company}, training records",
            values: { company },
          })}
        </h1>
        <p className="text-muted-foreground text-sm">
          {[
            t({
              description: "The day a file of training records was made.",
              message: "Made on {day}",
              values: { day: day(madeOn) },
            }),
            (from ?? to) &&
              t({
                description: "The days a file of training records covers.",
                message: "from {from} to {to}",
                values: { from: day(from), to: day(to ?? madeOn) },
              }),
          ]
            .filter(Boolean)
            .join(", ")}
        </p>
        <p className="max-w-prose text-sm">{shows}</p>
      </header>
      {trainings.map((training) => (
        <TrainingProof key={training.id} training={training} />
      ))}
      {words.length > 0 && (
        <PageSection className="gap-6">
          <PageSectionTitle className="text-lg">
            {t({
              description: "Over the exact words of the courses and policies people were shown.",
              message: "What they were taught, word for word",
            })}
          </PageSectionTitle>
          {words.map(({ hash, language: written, title, words: text }) => (
            <details className="border-border border-b pb-4" key={hash} open={isWhole}>
              <summary className="cursor-pointer text-sm font-medium">
                {[title, language(written)].filter(Boolean).join(", ")}
              </summary>
              <p className="max-w-prose pt-3 text-sm whitespace-pre-line">{text}</p>
            </details>
          ))}
        </PageSection>
      )}
    </div>
  );
}
