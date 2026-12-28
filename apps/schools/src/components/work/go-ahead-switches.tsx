"use client";

import { readName } from "@zoonk/core/schools/places/read-name";
import { type ClassWork } from "@zoonk/core/schools/work/get-class-work";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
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

/** Whether students may open lessons the class hasn't reached, in each subject that follows a course. */
export function GoAheadSwitches({
  languages,
  subjects,
}: Pick<ClassWork, "languages" | "subjects">) {
  const t = useExtracted();
  const language = useAppLocale();

  const withCourse = subjects.filter(({ courses }) =>
    courses.some(({ courseId }) => courseId !== null),
  );

  const title = t({
    description: "Over switches: students may open lessons their class hasn't reached.",
    message: "Students can go ahead",
  });

  const isAlone = withCourse.length === 1 && subjects.length === 1;

  return (
    withCourse.length > 0 && (
      <PageSection>
        {!isAlone && <PageSectionTitle>{title}</PageSectionTitle>}
        <ListGroup>
          {withCourse.map((subject) => (
            <GoAheadSwitch
              key={subject.id}
              label={isAlone ? title : readName({ language, languages, name: subject.name })}
              subject={subject}
            />
          ))}
        </ListGroup>
      </PageSection>
    )
  );
}
