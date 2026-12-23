import { type DocumentProps, PrintDocument } from "../print-document";
import { PrintText, type SpeakMath } from "../print-text";
import { type School, SchoolHeader } from "../school-header";

type PlanStep = {
  /** In words, such as "5 min". */
  length: string;
  minutes: number;
  text: string;
  /** On the clock, such as "9:05". */
  time: string;
  title: string;
};

type ClassPlanProps = DocumentProps & {
  /** What to tick off before class. */
  bring: { items: string[]; title: string };
  details: string[];
  school: School;
  speakMath: SpeakMath;
  steps: PlanStep[];
  title: string;
};

/** A class on one page, each step as tall as it is long, so a glance says where the class should be. */
export function ClassPlan({
  bring,
  details,
  school,
  speakMath,
  steps,
  title,
  ...document
}: ClassPlanProps) {
  const minutes = steps.reduce((total, step) => total + step.minutes, 0);

  return (
    <PrintDocument {...document} footer={`${school.name} · ${title}`} kind="class-plan">
      <SchoolHeader details={details} school={school} />
      <h1>{title}</h1>
      <section>
        <h2>{bring.title}</h2>
        <ul data-slot="tick-list">
          {bring.items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>
      <ol data-slot="plan-steps">
        {steps.map((step) => (
          <li
            key={step.time}
            style={{ minHeight: `calc(var(--steps) * ${step.minutes / minutes})` }}
          >
            <p data-slot="plan-time">
              <strong>{step.time}</strong>
              <span>{step.length}</span>
            </p>
            <div>
              <h2>{step.title}</h2>
              <p>
                <PrintText speakMath={speakMath} text={step.text} />
              </p>
            </div>
          </li>
        ))}
      </ol>
    </PrintDocument>
  );
}
