"use client";

import { readName } from "@zoonk/core/schools/places/read-name";
import { type ClassWork } from "@zoonk/core/schools/work/get-class-work";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { SwitchSettingRow } from "@zoonk/learn/_components/setting-rows";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useOptimistic, useTransition } from "react";
import { letGoAheadAction } from "./work-actions";

function GoAheadSwitch({
  label,
  subject: { id, mayGoAhead },
}: {
  label: string;
  subject: ClassWork["subjects"][number];
}) {
  const failed = useChangeSaveFailed();
  const [isOn, setIsOn] = useOptimistic(mayGoAhead);
  const [, startSaving] = useTransition();

  const change = (next: boolean) =>
    startSaving(async () => {
      setIsOn(next);

      const { data: saved } = await safeAsync(() =>
        letGoAheadAction({ classSubjectId: id, mayGoAhead: next }),
      );

      if (!saved) {
        failed();
      }
    });

  return <SwitchSettingRow checked={isOn} label={label} onCheckedChange={change} />;
}

/** Whether students may open lessons the class hasn't reached, subject by subject. */
export function GoAheadSwitches({
  languages,
  subjects,
}: Pick<ClassWork, "languages" | "subjects">) {
  const t = useExtracted();
  const language = useAppLocale();

  return (
    <ListGroup>
      {subjects.map((subject) => (
        <GoAheadSwitch
          key={subject.id}
          label={
            subjects.length > 1
              ? t({
                  description:
                    "A switch: students may open lessons their class hasn't reached. {subject} is a school subject.",
                  message: "Students can go ahead in {subject}",
                  values: { subject: readName({ language, languages, name: subject.name }) },
                })
              : t({
                  description: "A switch: students may open lessons their class hasn't reached.",
                  message: "Students can go ahead",
                })
          }
          subject={subject}
        />
      ))}
    </ListGroup>
  );
}
