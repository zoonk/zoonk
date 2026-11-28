import { getMinutesFormatter } from "@/lib/public/public-labels";
import { KindMark } from "@zoonk/learn/_components/kind-tile";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { cn } from "@zoonk/ui/lib/utils";
import { FACT_SEPARATOR } from "@zoonk/utils/facts";
import { getExtracted, getFormatter } from "next-intl/server";
import { EXAMPLE_ROW_HEIGHT_CLASS, ExampleCard, ExampleCardHead } from "./example-card";
import { GoalSection } from "./goal-section";
import { getExampleSet } from "./landing-examples";

const TITLE_ID = "exams-title";

function bold(chunks: React.ReactNode) {
  return <b className="font-semibold">{chunks}</b>;
}

function keepNumbersWithUnits(text: string): string {
  return text.replaceAll(/(?<=\d) /gu, " ");
}

/** A range like "10–12 Punkte" or "62–70点": its numbers big, its unit small. */
function splitScore(range: string): { number: string; unit: string } {
  const match = /^(?<number>.*[\d%])(?<unit>.*)$/u.exec(range);
  return { number: match?.groups?.number ?? range, unit: match?.groups?.unit ?? "" };
}

async function MockResult() {
  const t = await getExtracted();
  const format = await getFormatter();
  const { exam } = await getExampleSet();
  const { mock } = exam;
  const formatMinutes = await getMinutesFormatter();
  const list = (topics: readonly string[]) => format.list(topics, { type: "conjunction" });

  const details = [
    mock.questions && keepNumbersWithUnits(mock.questions),
    mock.minutes !== undefined && formatMinutes(mock.minutes),
  ]
    .filter(Boolean)
    .join(FACT_SEPARATOR);

  return (
    <ExampleCard>
      <ExampleCardHead
        detail={details}
        title={t("Mock exam {number, number} · {name}", { name: mock.name, number: 2 })}
      />

      <div className="@container mt-6 flex flex-wrap items-end gap-x-8 gap-y-6">
        {mock.scores.map((score) => {
          const { number, unit } = splitScore(score.range);

          return (
            <div className="flex min-w-0 flex-col" key={score.label}>
              <p className="text-muted-foreground text-compact">{score.label}</p>
              <p className="text-readout mt-1.5 text-3xl whitespace-nowrap @sm:text-[2.5rem] @lg:text-[3.5rem]">
                {number}
                {unit && (
                  <span className="text-muted-foreground text-[max(0.3em,0.9375rem)] font-medium tracking-normal">
                    {unit}
                  </span>
                )}
              </p>
              <p className="text-muted-foreground text-compact mt-2">
                {t({
                  description:
                    "Exams report a score, a grade or a band (13–15/20, 2–3등급): use the word that fits your country's exam.",
                  message: "Estimated score",
                })}
              </p>
            </div>
          );
        })}
      </div>

      <ul className="divided-rows text-reading mt-6 border-t leading-snug">
        <li className={cn(EXAMPLE_ROW_HEIGHT_CLASS, "flex items-center gap-3 py-2.5")}>
          <DoneMark />
          <span>
            {t.rich({
              description:
                "Before the topics a mock exam's answers were mostly right on. In Brazilian Portuguese: “<b>Indo bem:</b> {topics}”.",
              message: "<b>Going well:</b> {topics}",
              values: { b: bold, topics: list(mock.firm) },
            })}
          </span>
        </li>
        <li className={cn(EXAMPLE_ROW_HEIGHT_CLASS, "flex items-center gap-3 py-2.5")}>
          <KindMark className="size-4" kind="review" />
          <span>
            {t.rich("<b>To review:</b> {topics}", { b: bold, topics: list(mock.review) })}
          </span>
        </li>
        <li className={cn(EXAMPLE_ROW_HEIGHT_CLASS, "flex items-center gap-3 py-2.5")}>
          <KindMark className="size-4" kind="mistakes" />
          <span>
            {t.rich({
              description:
                "In Brazilian Portuguese: “<b>7 erros</b> guardados para você praticar”.",
              message:
                "<b>{count, plural, one {# mistake} other {# mistakes}}</b> saved for you to practice",
              values: { b: bold, count: mock.mistakes },
            })}
          </span>
        </li>
      </ul>
    </ExampleCard>
  );
}

export async function ExamSection() {
  const t = await getExtracted();
  const { exams } = await getExampleSet();

  return (
    <GoalSection
      label={t({
        description:
          "A section label for goals like school-leaving, entrance and civil service exams. In Brazilian Portuguese: “Provas e concursos”.",
        message: "Tests and exams",
      })}
      lead={t({
        description:
          "{exams} lists exams people in your country study for, ending with a school test, such as “concurso, Enem, OAB, vestibular ou prova da escola”. In Brazilian Portuguese: “Qualquer prova, como concurso, Enem, OAB, vestibular ou prova da escola: o plano segue as matérias e os tópicos dela. Na reta final, simulados no formato e no tempo da prova real mostram uma estimativa da sua pontuação e o que ainda falta.”",
        message:
          "Any exam, such as {exams}: your plan follows its subjects and topics. In the final stretch, mock exams in the real exam's format and time show an estimate of your score and what's still missing.",
        values: { exams },
      })}
      subject="exams"
      title={t({
        description: "In Brazilian Portuguese: “Tudo o que cai, dividido até o dia da prova.”",
        message: "Everything on the exam, split up until exam day.",
      })}
      titleId={TITLE_ID}
    >
      <MockResult />
    </GoalSection>
  );
}
