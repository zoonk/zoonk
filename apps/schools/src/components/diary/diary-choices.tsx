"use client";

import { getDiaryPath } from "@/lib/school-paths";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { useRouter } from "next/navigation";
import { useOptimistic, useTransition } from "react";

const ALL = "";

type Choice = { key: string; name: string };

/** Which subject and which term are on the paper. */
export function DiaryChoices({
  allSubjects,
  classId,
  shown,
  subjectLabel,
  subjects,
  termLabel,
  terms,
}: {
  /** What every subject together is called. */
  allSubjects: string;
  classId: string;
  shown: { subjectId: string | null; termKey: string };
  subjectLabel: string;
  subjects: readonly Choice[];
  termLabel: string;
  terms: readonly Choice[];
}) {
  const router = useRouter();
  const [isOpening, startOpening] = useTransition();
  const [picked, setPicked] = useOptimistic(shown);

  const pick = (next: Partial<typeof shown>) => {
    const { subjectId, termKey } = { ...picked, ...next };

    const path: `/${string}` = getDiaryPath({
      classId,
      subjectId: subjectId ?? undefined,
      termKey,
    });

    startOpening(() => {
      setPicked({ subjectId, termKey });
      router.replace(path, { scroll: false });
    });
  };

  return (
    <div aria-busy={isOpening} className="flex min-w-0 flex-wrap gap-2">
      {subjects.length > 1 && (
        <NativeSelect
          aria-label={subjectLabel}
          onChange={({ target: { value } }) => pick({ subjectId: value || null })}
          size="sm"
          value={picked.subjectId ?? ALL}
        >
          <NativeSelectOption value={ALL}>{allSubjects}</NativeSelectOption>
          {subjects.map(({ key, name }) => (
            <NativeSelectOption key={key} value={key}>
              {name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      )}
      <NativeSelect
        aria-label={termLabel}
        onChange={({ target: { value } }) => pick({ termKey: value })}
        size="sm"
        value={picked.termKey}
      >
        {terms.map(({ key, name }) => (
          <NativeSelectOption key={key} value={key}>
            {name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </div>
  );
}
