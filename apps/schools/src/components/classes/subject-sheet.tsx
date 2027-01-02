"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { removeSubjectAction, saveSubjectAction } from "@/lib/class-actions";
import { useChange } from "@/lib/use-change";
import { getUsualMinutes, readHours, writeHours } from "@zoonk/core/schools/classes/class-hours";
import { isSameHours } from "@zoonk/core/schools/classes/class-timetable";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { type ClassView, type Person, type SubjectView } from "./class-setup-view";
import { HoursField } from "./hours-field";
import { useTeacherWhy } from "./use-teacher-why";

const NOBODY = "";
const THE_YEARS = "";

type GradeOfSubject = SubjectView["grades"][number];

/** What this class follows in one grade, when it isn't what the year says. */
function CurriculumField({
  curricula,
  grade,
  name,
  onChange,
  value,
}: {
  curricula: ClassView["curricula"];
  grade: GradeOfSubject;
  name: string;
  onChange: (value: string) => void;
  value: string;
}) {
  const t = useExtracted();
  const id = useId();

  return (
    <Field>
      <FieldLabel htmlFor={id}>{name}</FieldLabel>
      <NativeSelect
        className="w-full"
        id={id}
        onChange={(event) => onChange(event.target.value)}
        value={value}
      >
        <NativeSelectOption value={THE_YEARS}>
          {t({
            description: "[curriculum] A class that follows the curriculum its whole school does.",
            message: "The school’s",
          })}
        </NativeSelectOption>
        {curricula.map(({ name: curriculum, publisherId }) => (
          <NativeSelectOption key={`${grade.grade} ${publisherId}`} value={publisherId}>
            {curriculum}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </Field>
  );
}

/** One subject of the class: who teaches it, when, and what it follows. */
export function SubjectSheet({
  onClose,
  schoolClass: { curricula, cycle, grades, id: classId, isAlone, teacher: classTeacher },
  subject,
  teachers,
}: {
  onClose: () => void;
  schoolClass: ClassView;
  subject: SubjectView;
  teachers: readonly Person[];
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const teacherId = useId();
  const teacherWhy = useTeacherWhy();
  const router = useRouter();

  const { change, pending } = useChange(
    {},
    {
      onRefused: {
        changedMeanwhile: () => {
          onClose();
          router.refresh();
        },
      },
    },
  );

  const { change: remove, pending: removing } = useChange();
  const [teacher, setTeacher] = useState(subject.teacher?.id ?? NOBODY);

  const [text, setText] = useState(() =>
    writeHours({ cycle, language: locale, meets: subject.meets }),
  );

  const [follows, setFollows] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      subject.grades.map(({ curriculum, grade, isOwn }) => [
        grade,
        isOwn ? (curriculum ?? "") : THE_YEARS,
      ]),
    ),
  );

  const read = readHours({
    cycle,
    language: locale,
    minutes: getUsualMinutes(subject.meets),
    text,
  });

  const fitting = curricula.filter(({ counts }) =>
    counts.some((count) => count.subject === subject.key),
  );

  const isTaught = subject.teacher !== null;

  function save() {
    const hasNewHours = !isSameHours(read.meets, subject.meets);
    const hasNewTeacher = teacher !== (subject.teacher?.id ?? NOBODY);
    const classSubjectId = subject.id;

    const followed = subject.grades
      .filter(({ curriculum, grade, isOwn }) => {
        const before = isOwn ? (curriculum ?? "") : THE_YEARS;
        return follows[grade] !== before;
      })
      .map(({ grade }) => ({ classSubjectId, curriculum: follows[grade] || null, grade }));

    return saveSubjectAction({
      curricula: followed,
      hours: hasNewHours
        ? { classId, hours: [{ classSubjectId, meets: read.meets, was: subject.meets }] }
        : undefined,
      teacher: hasNewTeacher ? { classSubjectId, personId: teacher || null } : undefined,
    });
  }

  return (
    <FormSheet
      busy={pending}
      canSave={read.unread.length === 0}
      onClose={onClose}
      onSubmit={() =>
        change(save, {
          onDone: onClose,
          why: {
            ...teacherWhy,
            changedMeanwhile: t("Someone else just changed it. Open it again."),
          },
        })
      }
      title={subject.name}
    >
      <HoursField cycle={cycle} onChange={setText} read={read} text={text} />
      {!isAlone && (
        <Field>
          <FieldLabel htmlFor={teacherId}>{t("Who teaches it")}</FieldLabel>
          <NativeSelect
            className="w-full"
            id={teacherId}
            onChange={(event) => setTeacher(event.target.value)}
            value={teacher}
          >
            <NativeSelectOption value={NOBODY}>
              {classTeacher
                ? t("{name}, the class teacher", { name: classTeacher.name })
                : t({ description: "A subject that has no teacher.", message: "No teacher yet" })}
            </NativeSelectOption>
            {teachers.map(({ id, name }) => (
              <NativeSelectOption key={id} value={id}>
                {name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
      )}
      {fitting.length > 0 &&
        subject.grades.map((grade) => (
          <CurriculumField
            curricula={fitting}
            grade={grade}
            key={grade.grade}
            name={
              subject.grades.length > 1
                ? t({
                    description: "Which curriculum one grade of a class follows.",
                    message: "Curriculum, {grade}",
                    values: { grade: grades.find(({ key }) => key === grade.grade)?.name ?? "" },
                  })
                : t("Curriculum")
            }
            onChange={(value) => setFollows({ ...follows, [grade.grade]: value })}
            value={follows[grade.grade] ?? THE_YEARS}
          />
        ))}
      {!isTaught && (
        <Button
          busy={removing}
          className="self-start"
          onClick={() =>
            remove(() => removeSubjectAction(subject.id), {
              onDone: onClose,
              why: { inUse: t("Something was already planned or marked in it, so it stays.") },
            })
          }
          size="sm"
          type="button"
          variant="outline"
        >
          {t({ description: "Takes a subject out of a class.", message: "Remove from this class" })}
        </Button>
      )}
    </FormSheet>
  );
}
