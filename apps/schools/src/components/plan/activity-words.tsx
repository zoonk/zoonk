import { type PlanContent } from "@zoonk/core/schools/library/plan-content";
import { useExtracted } from "next-intl";
import { useGroupsLine } from "./use-class-sets";

function Labeled({ label, text }: { label: string; text: string | null }) {
  return (
    text && (
      <p>
        <b className="font-medium">{label}</b> {text}
      </p>
    )
  );
}

/** The activity written out, for a teacher who has never run it. */
export function ActivityWords({
  activity,
  students = null,
}: {
  activity: PlanContent["plan"]["activity"];
  /** How many it's given to. Null where nobody knows the class. */
  students?: number | null;
}) {
  const t = useExtracted();
  const { answer, groups, groupSize, prepare, question, safety, steps, trouble } = activity;
  const line = useGroupsLine({ groupSize, students });

  return (
    <div className="flex max-w-[62ch] flex-col gap-3 text-sm leading-6">
      <p>
        <b className="font-medium">{line}</b> {groups}
      </p>
      <Labeled label={t("Before class")} text={prepare} />
      <ol className="flex flex-col gap-2">
        {steps.map((step, index) => (
          <li className="flex gap-3" key={step}>
            <span className="text-muted-foreground w-4 shrink-0 font-mono text-xs leading-6 tabular-nums">
              {index + 1}
            </span>
            <span>{step}</span>
          </li>
        ))}
      </ol>
      <p className="text-base font-medium">
        <q>{question}</q>
      </p>
      <Labeled
        label={t({ description: "What students who got it answer.", message: "They say" })}
        text={answer}
      />
      <Labeled
        label={t({
          description: "[in-class] What a teacher can do when an activity isn't working.",
          message: "If it goes wrong",
        })}
        text={trouble}
      />
      <Labeled
        label={t({ description: "What to be careful with in an activity.", message: "Careful" })}
        text={safety}
      />
    </div>
  );
}
