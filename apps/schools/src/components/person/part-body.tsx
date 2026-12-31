import { ComeBacks } from "@/components/attention/come-backs";
import { FamilyAsks } from "@/components/data/family-asks";
import { ContactRows } from "@/components/people/contact-rows";
import { PersonAi } from "@/components/people/person-ai";
import { PersonClasses } from "@/components/people/person-classes";
import { PersonFacts } from "@/components/people/person-facts";
import { PersonHealth } from "@/components/people/person-health";
import { SamePerson } from "@/components/people/same-person";
import { StudentAway } from "@/components/student/student-away";
import { StudentDays } from "@/components/student/student-days";
import { StudentLearning } from "@/components/student/student-learning";
import { StudentNotes } from "@/components/student/student-notes";
import { StudentWriting } from "@/components/student/student-writing";
import { type PersonPart } from "@/lib/person-paths";
import { type ReadPerson } from "@/lib/read-person";
import { getComeBacks } from "@zoonk/core/schools/attention/get-talks";
import { getAiNoes } from "@zoonk/core/schools/families/get-family";
import { getNotes } from "@zoonk/core/schools/notes/get-notes";
import { getClassChoices, getContacts } from "@zoonk/core/schools/people/get-people";
import { getMySchools } from "@zoonk/core/schools/schools/my-schools";
import { FamilyPart } from "./family-part";
import { JobsPart } from "./jobs-part";
import { mayWriteAway } from "./list-parts";

type PartProps = { ask: string | undefined; read: ReadPerson };

async function AiPart({ read }: PartProps) {
  const noes = await getAiNoes({ personId: read.person.id });
  return noes.status === "ready" && <PersonAi {...noes.data} personId={read.person.id} />;
}

async function ClassPart({ ask, read: { person } }: PartProps) {
  const { schoolId } = person;

  const [mine, classes] = await Promise.all([getMySchools(), getClassChoices({ schoolId })]);

  return (
    <PersonClasses
      classes={classes.status === "ready" ? classes.data : []}
      person={person}
      startsWith={ask === "leave" || ask === "move" ? ask : null}
      timeZone={mine?.schools.find(({ id }) => id === schoolId)?.timeZone ?? "UTC"}
    />
  );
}

async function ContactsPart({ read: { areas, person } }: PartProps) {
  const contacts = await getContacts({ personId: person.id });

  return (
    contacts.status === "ready" && (
      <ContactRows
        canChange={areas.contacts === "change"}
        contacts={contacts.data.own}
        personId={person.id}
      />
    )
  );
}

function DaysPart({ ask, read }: PartProps) {
  const { person } = read;

  const away = mayWriteAway(read) && (
    <StudentAway name={person.student.name.full} personId={person.id} startsOpen={ask === "away"} />
  );

  return person.student.may.seeAttendance ? (
    <StudentDays personId={person.id}>{away}</StudentDays>
  ) : (
    away
  );
}

async function DetailsPart({ read: { areas, isStudent, person } }: PartProps) {
  const contacts = isStudent ? await getContacts({ personId: person.id }) : null;
  const reach = contacts?.status === "ready" ? contacts.data : null;

  return (
    <PersonFacts
      canChangeEmail={isStudent && areas.contacts === "change" && reach?.takesEmail === true}
      canChangeReach={isStudent && areas.contacts === "change" && person.keepsRecords}
      emails={reach?.studentEmails}
      homeAddress={reach?.homeAddress}
      isStudent={isStudent}
      person={person}
    />
  );
}

function HealthPart({ read: { areas, person } }: PartProps) {
  return <PersonHealth canChange={areas.health === "change"} personId={person.id} />;
}

async function NotesPart({ read: { person } }: PartProps) {
  const { id: personId, student } = person;

  const [notes, steps] = await Promise.all([
    student.may.seeNotes ? getNotes({ personId }) : null,
    student.may.writeNotes ? getComeBacks({ personId }) : null,
  ]);

  return (
    <>
      {notes?.status === "ready" && (
        <StudentNotes
          canWrite={student.may.writeNotes}
          hasFamilies={notes.data.hasFamilies}
          kinds={notes.data.kinds}
          name={student.name.full}
          notes={notes.data.notes}
          personId={personId}
          today={notes.data.today}
        />
      )}
      {steps?.status === "ready" && steps.data.canChange && (
        <ComeBacks
          steps={steps.data.steps}
          student={{ id: personId, name: student.name.full }}
          today={steps.data.today}
        />
      )}
    </>
  );
}

function RecordsPart({ read: { person } }: PartProps) {
  return (
    <FamilyAsks
      hasFamily={person.hasFamilies}
      hasLeft={person.hasLeft}
      name={person.name}
      personId={person.id}
      schoolId={person.schoolId}
    />
  );
}

function TwinPart({ read: { person } }: PartProps) {
  return <SamePerson person={person} />;
}

function WorkPart({ read: { person } }: PartProps) {
  return (
    <>
      <StudentLearning classId={person.student.classes[0]?.id} personId={person.id} />
      <StudentWriting personId={person.id} />
    </>
  );
}

const BODIES = {
  ai: AiPart,
  class: ClassPart,
  contacts: ContactsPart,
  days: DaysPart,
  details: DetailsPart,
  family: FamilyPart,
  health: HealthPart,
  jobs: JobsPart,
  notes: NotesPart,
  records: RecordsPart,
  twin: TwinPart,
  work: WorkPart,
} as const satisfies Record<PersonPart, React.ComponentType<PartProps>>;

/** One part of somebody's page, whole. */
export function PartBody({ part, ...props }: PartProps & { part: PersonPart }) {
  const Body = BODIES[part];
  return <Body {...props} />;
}
