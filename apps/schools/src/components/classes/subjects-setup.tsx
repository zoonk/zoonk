"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { TextField } from "@/components/app/text-field";
import {
  addNamedSubjectAction,
  addSubjectAction,
  setClassTeacherAction,
} from "@/lib/class-actions";
import { getTimetablePath } from "@/lib/school-paths";
import { getSchoolSubject } from "@/lib/school-subject";
import { useChange } from "@/lib/use-change";
import { writeHours } from "@zoonk/core/schools/classes/class-hours";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import { SelectRow } from "@zoonk/learn/_components/select-row";
import { SubjectGlyph } from "@zoonk/learn/_components/subject-label";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { CalendarClockIcon, CircleAlertIcon, PlusIcon, UserIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type ClassView, type Person, type SubjectView } from "./class-setup-view";
import { SubjectSheet } from "./subject-sheet";
import { useTeacherWhy } from "./use-teacher-why";

const MAX_SUBJECT = 80;
const NOBODY = "";

/** Who has the class, from everyone who works at the school. */
function TeacherRow({
  icon,
  label,
  none,
  onPick,
  pending,
  taughtBy,
  teacher,
  teachers,
}: {
  icon?: React.ReactNode;
  label: string;
  /** What nobody reads as. */
  none: string;
  onPick: (personId: string | null) => void;
  pending: boolean;
  taughtBy: string;
  teacher: Person | null;
  teachers: readonly Person[];
}) {
  return (
    <SelectRow
      icon={icon}
      label={label}
      onChange={(value) => onPick(value === NOBODY ? null : value)}
      pending={pending}
      shown={taughtBy || none}
      value={teacher?.id ?? NOBODY}
    >
      <option value={NOBODY}>{none}</option>
      {teachers.map(({ id, name }) => (
        <option key={id} value={id}>
          {name}
        </option>
      ))}
    </SelectRow>
  );
}

function ClassTeacher({
  schoolClass: { id, taughtBy, teacher },
  teachers,
}: {
  schoolClass: ClassView;
  teachers: readonly Person[];
}) {
  const t = useExtracted();
  const why = useTeacherWhy();
  const { change, pending } = useChange();

  return (
    <TeacherRow
      icon={<UserIcon aria-hidden="true" />}
      label={t({
        description: "The teacher who has a class for everything.",
        message: "Class teacher",
      })}
      none={t({ description: "A class that has no teacher for everything.", message: "Nobody" })}
      onPick={(personId) => change(() => setClassTeacherAction({ classId: id, personId }), { why })}
      pending={pending}
      taughtBy={taughtBy}
      teacher={teacher}
      teachers={teachers}
    />
  );
}

type Props = { schoolClass: ClassView; teachers: readonly Person[] };

function SubjectRow({
  onOpen,
  schoolClass: { cycle, isAlone, subjects, taughtBy: classTaughtBy, teacher: classTeacher },
  subject: { clash, key, meets, name, taughtBy, teacher },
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
              {taughtBy ||
                classTaughtBy ||
                t({ description: "A subject that has no teacher.", message: "Nobody yet" })}
            </ListRowDescription>
          )
        )}
        {/* With several, the timetable has them all, in the week they make. */}
        {meets.length > 0 && subjects.length === 1 && (
          <ListRowDescription className="font-mono">
            {keepTimesWhole(writeHours({ cycle, language: locale, meets }))}
          </ListRowDescription>
        )}
      </ListRowContent>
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

/** A university writes what each class studies, by the name it goes by there. */
function NameSubject({ schoolClass: { id } }: Pick<Props, "schoolClass">) {
  const t = useExtracted();
  const { change, pending } = useChange();
  const [isOpen, setIsOpen] = useState(false);
  const [name, setName] = useState("");

  return (
    <>
      <ListRowButton aria-haspopup="dialog" onClick={() => setIsOpen(true)}>
        <ListRowIcon>
          <PlusIcon aria-hidden="true" />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>{t("Add a subject")}</ListRowTitle>
        </ListRowContent>
      </ListRowButton>
      <FormSheet
        busy={pending}
        canSave={name.trim() !== ""}
        onClose={() => setIsOpen(false)}
        onSubmit={() =>
          change(() => addNamedSubjectAction({ classId: id, name }), {
            onDone: () => {
              setName("");
              setIsOpen(false);
            },
          })
        }
        open={isOpen}
        title={t("Add a subject")}
      >
        <TextField
          autoComplete="off"
          autoFocus
          label={t({
            description: "[profile-or-buddy-name] What a person, a class or a role is called.",
            message: "Name",
          })}
          maxLength={MAX_SUBJECT}
          onChange={setName}
          required
          value={name}
        />
      </FormSheet>
    </>
  );
}

/** Who teaches what in a class, for whoever keeps it. Each line opens what changes it. */
export function SubjectsSetup({ schoolClass, teachers }: Props) {
  const t = useExtracted();
  const [open, setOpen] = useState<string | null>(null);
  const subject = schoolClass.subjects.find(({ id }) => id === open);

  return (
    <PageSection>
      <PageSectionHeader>
        <PageSectionTitle>{t("Subjects")}</PageSectionTitle>
        {schoolClass.subjects.length > 1 && (
          <LearnLink
            className={buttonVariants({ size: "sm", variant: "outline" })}
            href={getTimetablePath(schoolClass.id)}
          >
            <CalendarClockIcon aria-hidden="true" data-icon="inline-start" />
            {t("Timetable")}
          </LearnLink>
        )}
      </PageSectionHeader>
      <ListGroup>
        {!schoolClass.isAlone && <ClassTeacher schoolClass={schoolClass} teachers={teachers} />}
        {schoolClass.subjects.map((one) => (
          <SubjectRow
            key={one.id}
            onOpen={() => setOpen(one.id)}
            schoolClass={schoolClass}
            subject={one}
          />
        ))}
        {schoolClass.namesSubjects ? (
          <NameSubject schoolClass={schoolClass} />
        ) : (
          <AddSubject schoolClass={schoolClass} />
        )}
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
