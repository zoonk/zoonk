"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { addStudentsAction, addSubjectAction, removeClassAction } from "@/lib/class-actions";
import { getSchoolSubject } from "@/lib/school-subject";
import { useChange } from "@/lib/use-change";
import { writeHours } from "@zoonk/core/schools/classes/class-hours";
import {
  ListGroup,
  ListRow,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import { SelectRow } from "@zoonk/learn/_components/select-row";
import { SubjectGlyph } from "@zoonk/learn/_components/subject-label";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { CircleAlertIcon, PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { ClassFacts } from "./class-facts";
import { type ClassView, type Person, type SubjectView } from "./class-setup-view";
import { NamesField } from "./names-field";
import { SubjectSheet } from "./subject-sheet";

type Props = { schoolClass: ClassView; teachers: readonly Person[] };

function SubjectRow({
  onOpen,
  schoolClass: { cycle, isAlone, teacher: classTeacher },
  subject: { clash, key, meets, name, teacher },
}: Pick<Props, "schoolClass"> & { onOpen: () => void; subject: SubjectView }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const shown = teacher ?? classTeacher;

  return (
    <ListRowButton aria-haspopup="dialog" onClick={onOpen}>
      <ListRowLeading>
        <SubjectGlyph subject={getSchoolSubject(key)} />
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle>{name}</ListRowTitle>
        {clash && shown ? (
          <ListRowDescription className="text-foreground flex items-center gap-1.5">
            <CircleAlertIcon aria-hidden="true" className="text-warning size-3.5 shrink-0" />
            {t("{teacher} has {name} at that time too", {
              name: clash.className,
              teacher: shown.name,
            })}
          </ListRowDescription>
        ) : (
          !isAlone && (
            <ListRowDescription>
              {shown?.name ??
                t({ description: "A subject that has no teacher.", message: "Nobody yet" })}
            </ListRowDescription>
          )
        )}
      </ListRowContent>
      <ListRowTrailing className="max-w-1/2 text-end">
        {meets.length > 0 && keepTimesWhole(writeHours({ cycle, language: locale, meets }))}
      </ListRowTrailing>
    </ListRowButton>
  );
}

/** "9:00–9:50 AM" goes to the next line whole. */
function keepTimesWhole(hours: string): string {
  return hours.replaceAll("–", "\u2060–\u2060").replaceAll(/\s(?=[AP]M)/gu, "\u00A0");
}

function AddSubject({ schoolClass: { canAdd, id } }: Pick<Props, "schoolClass">) {
  const t = useExtracted();
  const { change, pending } = useChange();
  const label = t("Add a subject");

  return (
    canAdd.length > 0 && (
      <SelectRow
        icon={<PlusIcon aria-hidden="true" />}
        label={label}
        onChange={(subjectKey) => change(() => addSubjectAction({ classId: id, subjectKey }))}
        pending={pending}
        shown=""
        value=""
      >
        <option disabled value="">
          {label}
        </option>
        {canAdd.map(({ key, name }) => (
          <option key={key} value={key}>
            {name}
          </option>
        ))}
      </SelectRow>
    )
  );
}

function Subjects({ schoolClass, teachers }: Props) {
  const t = useExtracted();
  const [open, setOpen] = useState<string | null>(null);
  const subject = schoolClass.subjects.find(({ id }) => id === open);

  return (
    <PageSection>
      <PageSectionTitle>{t("Subjects")}</PageSectionTitle>
      <ListGroup>
        {schoolClass.subjects.map((one) => (
          <SubjectRow
            key={one.id}
            onOpen={() => setOpen(one.id)}
            schoolClass={schoolClass}
            subject={one}
          />
        ))}
        <AddSubject schoolClass={schoolClass} />
      </ListGroup>
      {subject && (
        <SubjectSheet
          key={subject.id}
          onClose={() => setOpen(null)}
          schoolClass={schoolClass}
          subject={subject}
          teachers={teachers}
        />
      )}
    </PageSection>
  );
}

function AddStudents({
  onClose,
  schoolClass: { gradeKeys, grades, id },
}: Pick<Props, "schoolClass"> & { onClose: () => void }) {
  const t = useExtracted();
  const { change, pending } = useChange();
  const [students, setStudents] = useState("");
  const [gradeKey, setGradeKey] = useState(gradeKeys[0] ?? "");

  return (
    <FormSheet
      action={t({ description: "Puts more students in a class.", message: "Add" })}
      busy={pending}
      canSave={students.trim() !== ""}
      onClose={onClose}
      onSubmit={() =>
        change(() => addStudentsAction({ classId: id, gradeKey, students }), { onDone: onClose })
      }
      title={t("Add students")}
    >
      {gradeKeys.length > 1 && (
        <NativeSelect
          aria-label={t("Grade")}
          className="w-full"
          onChange={(event) => setGradeKey(event.target.value)}
          value={gradeKey}
        >
          {grades
            .filter(({ key }) => gradeKeys.includes(key))
            .map(({ key, name }) => (
              <NativeSelectOption key={key} value={key}>
                {name}
              </NativeSelectOption>
            ))}
        </NativeSelect>
      )}
      <NamesField onChange={setStudents} value={students} />
    </FormSheet>
  );
}

function Students({ schoolClass }: Pick<Props, "schoolClass">) {
  const t = useExtracted();
  const [adding, setAdding] = useState(false);

  return (
    <PageSection>
      <PageSectionHeader>
        <PageSectionTitle>
          {t("{count, plural, =0 {# students} one {# student} other {# students}}", {
            count: schoolClass.students,
          })}
        </PageSectionTitle>
        <Button onClick={() => setAdding(true)} size="sm" variant="outline">
          {t("Add students")}
        </Button>
      </PageSectionHeader>
      {adding && <AddStudents onClose={() => setAdding(false)} schoolClass={schoolClass} />}
    </PageSection>
  );
}

/** An empty class can go. One that ever had anyone stays, with its record. */
function RemoveClass({ schoolClass: { id } }: Pick<Props, "schoolClass">) {
  const t = useExtracted();
  const router = useRouter();
  const { change, pending } = useChange();

  return (
    <Button
      busy={pending}
      className="self-start"
      onClick={() =>
        change(() => removeClassAction(id), {
          onDone: () => router.replace("/classes"),
          why: { inUse: t("Someone was in this class, so it stays with its record.") },
        })
      }
      size="sm"
      variant="outline"
    >
      {t("Remove class")}
    </Button>
  );
}

/** Everything a class is set up with. Each line opens what changes it. */
export function ClassSetup({ schoolClass, teachers }: Props) {
  return (
    <div className="flex flex-col gap-9">
      <ClassFacts schoolClass={schoolClass} teachers={teachers} />
      <Subjects schoolClass={schoolClass} teachers={teachers} />
      {schoolClass.takesNames && <Students schoolClass={schoolClass} />}
      {schoolClass.students === 0 && <RemoveClass schoolClass={schoolClass} />}
    </div>
  );
}

const ROWS = ["w-12", "w-14", "w-32", "w-28", "w-24"];

export function ClassSetupSkeleton() {
  return (
    <ListGroup aria-hidden="true">
      {ROWS.map((width) => (
        <ListRow className="items-center" key={width}>
          <Skeleton className="size-4 shrink-0 rounded-sm" />
          <ListRowContent>
            <Skeleton className={`${width} h-3.5 rounded-sm`} />
          </ListRowContent>
          <Skeleton className="h-3.5 w-20 rounded-sm" />
        </ListRow>
      ))}
    </ListGroup>
  );
}
