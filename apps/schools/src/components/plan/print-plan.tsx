"use client";

import { readName } from "@zoonk/core/schools/places/read-name";
import { type PlanPage } from "@zoonk/core/schools/teaching/get-plan";
import { PrintNow } from "@zoonk/print/print-now";
import { InLanguage } from "../app/in-language";
import { useTimeName } from "./pick-time";
import { type PlanView } from "./plan-parts";
import { ClassPages } from "./print-class";

type Props = {
  content: NonNullable<PlanPage["content"]>;
  language: string;
  view: Pick<PlanView, "page" | "seen">;
};

function PlanPages({
  content,
  language,
  view: {
    page: { item },
    seen: { class: schoolClass, ...at },
  },
}: Props) {
  const nameTime = useTimeName(schoolClass.today);
  const { className, gradeName, languages, subjectName } = schoolClass;
  const read = (name: Record<string, string>) => readName({ language, languages, name });

  return (
    <ClassPages
      content={content}
      details={[`${read(subjectName)}, ${read(gradeName)}`, item.code ?? item.title]}
      language={language}
      schoolClass={schoolClass}
      starts={at.starts}
      title={`${className}, ${nameTime(at)}`}
    />
  );
}

/** Prints a class, all of it in the language it's written in. Its words are there before the print window opens. */
export function PrintPlan({ onDone, ...plan }: Props & { onDone: () => void }) {
  return (
    <InLanguage language={plan.language}>
      <PrintNow onDone={onDone}>
        <PlanPages {...plan} />
      </PrintNow>
    </InLanguage>
  );
}
