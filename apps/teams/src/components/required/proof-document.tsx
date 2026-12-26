import { readWords } from "@/lib/read-words";
import { findLawCard } from "@zoonk/core/requirements/requirements";
import { type InspectorFile } from "@zoonk/core/teams/proof/inspector";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted, useFormatter } from "next-intl";
import { useLanguageName, useRecordDay } from "./record-words";
import { RecordsTable } from "./records-table";
import { useMissingGroups } from "./whats-left";
import { WithEverything } from "./with-everything";

type Training = InspectorFile["trainings"][number];

/** Of somebody away nobody says why, since it's theirs. */
function Excused({ person: { excused, name } }: { person: Training["missing"][number] }) {
  const t = useExtracted();
  const day = useRecordDay();
  const until = excused?.until ?? null;

  if (excused?.isAway) {
    return (
      <p>
        {until
          ? t({
              description:
                "In proof of training: somebody who hasn't taken it since they're not at work for now.",
              message: "{name}, away until {day}",
              values: { day: day(until), name },
            })
          : t({
              description:
                "In proof of training: somebody who hasn't taken it since they're not at work for now.",
              message: "{name}, away",
              values: { name },
            })}
      </p>
    );
  }

  return (
    <p>
      {[
        t({
          description: "In proof of training: somebody who doesn't need it until a day.",
          message: "{name}, excused until {day}",
          values: { day: day(until), name },
        }),
        excused?.why,
      ]
        .filter(Boolean)
        .join(". ")}
    </p>
  );
}

/** Nobody is left out of the file by being quiet about them. */
function Missing({ missing }: Pick<Training, "missing">) {
  const t = useExtracted();
  const format = useFormatter();
  const { excused, left, nothingYet } = useMissingGroups(missing);

  if (missing.length === 0) {
    return null;
  }

  return (
    <div className="flex flex-col gap-1 text-sm">
      {nothingYet.length > 0 && (
        <p>
          <span className="font-medium">
            {t({
              description: "Before the names of people who haven't taken a training.",
              message: "Missing, {count, number}:",
              values: { count: nothingYet.length },
            })}
          </span>{" "}
          {format.list(nothingYet.map(({ name }) => name))}
        </p>
      )}
      {left.map(({ label, people }) => (
        <p key={label}>
          <span className="font-medium">{`${label}:`}</span>{" "}
          {format.list(people.map(({ name }) => name))}
        </p>
      ))}
      {excused.map((person) => (
        <Excused key={person.name} person={person} />
      ))}
    </div>
  );
}

function NoRecords() {
  const t = useExtracted();

  return (
    <p className="text-muted-foreground text-sm">
      {t({
        description: "In proof of training, under one nobody took in the years asked for.",
        message: "No records in this time",
      })}
    </p>
  );
}

export function DoneDuties({ cardId, duties }: Pick<Training, "cardId" | "duties">) {
  const t = useExtracted();
  const day = useRecordDay();
  const locale = useAppLocale();
  const card = cardId ? findLawCard(cardId) : null;

  const done = duties.flatMap(({ by, id, on }) => {
    const ask = card?.asks.find((line) => line.id === id);
    return ask?.by === "company" ? [{ by, id, on, words: readWords(ask.todo, locale) }] : [];
  });

  return (
    done.length > 0 && (
      <div className="flex flex-col gap-1 text-sm">
        <h3 className="font-medium">
          {t({
            description:
              "In proof of training, over what a law asks of the company itself, such as hanging a poster, and who said it's done.",
            message: "Done by the company",
          })}
        </h3>
        <ul className="flex flex-col gap-1">
          {done.map(({ by, id, on, words }) => (
            <li className="flex flex-wrap items-baseline justify-between gap-x-4" key={id}>
              <span>{words}</span>
              <span className="text-muted-foreground text-xs">
                {[by, day(on)].filter(Boolean).join(", ")}
              </span>
            </li>
          ))}
        </ul>
      </div>
    )
  );
}

function TrainingProof({
  isShort,
  training: { cardId, duties, law, missing, records, title },
}: {
  isShort: boolean;
  training: Training;
}) {
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold tracking-[-0.01em] wrap-anywhere">{title}</h2>
        {law && (
          <a
            className="soft-link hit-area text-muted-foreground relative w-fit text-sm"
            href={law.url}
          >
            {law.name}
          </a>
        )}
      </div>
      <Missing missing={missing} />
      <DoneDuties cardId={cardId} duties={duties} />
      {records.length > 0 ? (
        <RecordsTable isShort={isShort} name={title} records={records} />
      ) : (
        <NoRecords />
      )}
    </section>
  );
}

function useWhatRecordsShow(): string {
  const t = useExtracted();

  return t({
    description: "At the foot of records of training, for a government inspector.",
    message:
      "Each line says what was kept. How somebody was logged in shows that their account finished the course, not who was looking at the screen.",
  });
}

/** Whoever was shown these words, where not everybody who took it was. */
function listReaders(trainings: readonly Training[], hash: string): string[] {
  const isTheirs = ({ textHashes }: Training["records"][number]) => textHashes.includes(hash);

  const all = trainings.flatMap(({ records }) =>
    records.some((record) => isTheirs(record)) ? records : [],
  );

  const readers = all.filter((record) => isTheirs(record));
  return readers.length < all.length ? [...new Set(readers.map(({ name }) => name))] : [];
}

function TaughtWords({ trainings, words }: Pick<InspectorFile, "trainings" | "words">) {
  const t = useExtracted();
  const format = useFormatter();
  const language = useLanguageName();

  if (words.length === 0) {
    return null;
  }

  return (
    <PageSection className="gap-6">
      <PageSectionTitle className="text-lg">
        {t({
          description: "Over the exact words of the courses and policies people were shown.",
          message: "What they were taught, word for word",
        })}
      </PageSectionTitle>
      {words.map(({ hash, language: written, title, words: text }) => {
        const readers = listReaders(trainings, hash);

        return (
          <article className="flex flex-col gap-3" key={hash}>
            <div className="flex flex-col gap-1">
              <h3 className="text-sm font-medium wrap-anywhere">
                {[title, language(written)].filter(Boolean).join(", ")}
              </h3>
              {readers.length > 0 && (
                <p className="text-muted-foreground text-xs">{format.list(readers)}</p>
              )}
            </div>
            <p className="max-w-prose text-sm wrap-anywhere whitespace-pre-line" lang={written}>
              {text}
            </p>
          </article>
        );
      })}
    </PageSection>
  );
}

function Trainings({
  isShort,
  trainings,
}: { isShort: boolean } & Pick<InspectorFile, "trainings">) {
  return trainings.map((training) => (
    <TrainingProof isShort={isShort} key={training.id} training={training} />
  ));
}

/** The list of who took what, and everything else that was kept behind one switch. */
export function ProofDocument({ file }: { file: InspectorFile }) {
  const t = useExtracted();
  const day = useRecordDay();
  const shows = useWhatRecordsShow();
  const { company, from, madeOn, team, to, trainings, words } = file;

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
        {team && <p className="text-lg font-medium">{team}</p>}
        <p className="text-muted-foreground text-sm">
          {[
            t({
              description: "The day a file of training records was made.",
              message: "Made on {day}",
              values: { day: day(madeOn) },
            }),
            (from ?? to) &&
              t({
                description: "[days] The days a file of training records covers.",
                message: "from {from} to {to}",
                values: { from: day(from), to: day(to ?? madeOn) },
              }),
          ]
            .filter(Boolean)
            .join(", ")}
        </p>
      </header>
      {trainings.length === 0 && <NoRecords />}
      <WithEverything
        everything={
          <>
            <Trainings isShort={false} trainings={trainings} />
            <TaughtWords trainings={trainings} words={words} />
            <p className="text-muted-foreground max-w-prose text-sm">{shows}</p>
          </>
        }
        list={<Trainings isShort trainings={trainings} />}
      />
    </div>
  );
}
