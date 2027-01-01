import { ComeBacks } from "@/components/attention/come-backs";
import { FamilyAsks } from "@/components/data/family-asks";
import { AddAdultButton } from "@/components/people/add-adult";
import { ContactRows } from "@/components/people/contact-rows";
import { PersonAi } from "@/components/people/person-ai";
import { MoveButton, PersonClasses } from "@/components/people/person-classes";
import { PersonFacts } from "@/components/people/person-facts";
import { SamePerson } from "@/components/people/same-person";
import { SaidAwayDays, TellAway } from "@/components/student/student-away";
import { StudentDays } from "@/components/student/student-days";
import { StudentLearning } from "@/components/student/student-learning";
import { AddNote, NoteRows } from "@/components/student/student-notes";
import { StudentWriting } from "@/components/student/student-writing";
import { type PersonPart } from "@/lib/person-paths";
import { type ReadPerson } from "@/lib/read-person";
import { getGivePath } from "@/lib/school-paths";
import { getComeBacks } from "@zoonk/core/schools/attention/get-talks";
import { getClass, getStudentLearning } from "@zoonk/core/schools/day/get-day";
import { getAiNoes } from "@zoonk/core/schools/families/get-family";
import { getNotes } from "@zoonk/core/schools/notes/get-notes";
import { getClassChoices, getContacts } from "@zoonk/core/schools/people/get-people";
import { getMySchools } from "@zoonk/core/schools/schools/my-schools";
import { getWritingRoad } from "@zoonk/core/schools/writing/get-writing";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { getExtracted } from "next-intl/server";
import { getKindPicture } from "../look/kind-stickers";
import { SchoolCover } from "../look/school-cover";
import { FamilyCan } from "./family-can";
import { FamilyPart } from "./family-part";
import { JobsPart } from "./jobs-part";
import { mayWriteAway } from "./list-parts";

/** Health asks for a second step first, and draws its own page. */
export type PagePart = Exclude<PersonPart, "health">;

type PartProps = { ask: string | undefined; read: ReadPerson };

async function AiPart({ read }: PartProps) {
  const noes = await getAiNoes({ personId: read.person.id });
  return noes.status === "ready" && <PersonAi {...noes.data} personId={read.person.id} />;
}

/** Today, by the school's own clock. */
async function readTimeZone(schoolId: string): Promise<string> {
  const mine = await getMySchools();
  return mine?.schools.find(({ id }) => id === schoolId)?.timeZone ?? "UTC";
}

async function ClassPart({ ask, read: { person } }: PartProps) {
  return (
    <PersonClasses
      isLeaving={ask === "leave"}
      person={person}
      timeZone={await readTimeZone(person.schoolId)}
    />
  );
}

async function Move({ ask, read: { person } }: PartProps) {
  const { schoolId } = person;

  const [timeZone, classes] = await Promise.all([
    readTimeZone(schoolId),
    getClassChoices({ schoolId }),
  ]);

  return (
    <MoveButton
      classes={classes.status === "ready" ? classes.data : []}
      person={person}
      startsOpen={ask === "move"}
      timeZone={timeZone}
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

function DaysPart({ read }: PartProps) {
  const { person } = read;

  return (
    <>
      {mayWriteAway(read) && <SaidAwayDays personId={person.id} />}
      {person.student.may.seeAttendance && <StudentDays personId={person.id} />}
    </>
  );
}

async function DetailsPart({ read: { areas, isStudent, person } }: PartProps) {
  const contacts = isStudent ? await getContacts({ personId: person.id }) : null;
  const reach = contacts?.status === "ready" ? contacts.data : null;
  const keepsEmail = isStudent && areas.contacts === "change" && reach !== null;

  return (
    <PersonFacts
      canChangeEmail={keepsEmail && reach.takesEmail}
      canChangeReach={isStudent && areas.contacts === "change" && person.keepsRecords}
      canClearEmail={keepsEmail && !reach.takesEmail}
      emails={reach?.studentEmails}
      homeAddress={reach?.homeAddress}
      isStudent={isStudent}
      person={person}
    />
  );
}

async function NotesPart({ read: { person } }: PartProps) {
  const { id: personId, student } = person;

  const [t, notes, steps] = await Promise.all([
    getExtracted(),
    student.may.seeNotes ? getNotes({ personId }) : null,
    student.may.writeNotes ? getComeBacks({ personId }) : null,
  ]);

  const seen = notes?.status === "ready" ? notes.data : null;

  return (
    <>
      {seen && seen.notes.length > 0 && <NoteRows notes={seen.notes} today={seen.today} />}
      {seen?.notes.length === 0 && (
        <CoverShelf>
          <SchoolCover
            ground="unwritten"
            picture={getKindPicture("notes")}
            title={t({
              description: "[about-student] Nobody wrote a note about a student yet.",
              id: "noTeacherNotes",
              message: "No notes yet",
            })}
          />
        </CoverShelf>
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

async function WriteNote({ read: { person } }: PartProps) {
  const { id: personId, student } = person;
  const notes = student.may.writeNotes ? await getNotes({ personId }) : null;

  return (
    notes?.status === "ready" && (
      <AddNote
        hasFamilies={notes.data.hasFamilies}
        kinds={notes.data.kinds}
        person={{ id: personId, name: student.name.full }}
      />
    )
  );
}

async function Tell({ ask, read }: PartProps) {
  const { person } = read;

  return (
    mayWriteAway(read) && (
      <TellAway name={person.student.name.full} personId={person.id} startsOpen={ask === "away"} />
    )
  );
}

/** One more adult. With nobody in the family yet, its page offers that large. */
async function AddAdultToFamily({ ask, read: { areas, person } }: PartProps) {
  const mayAdd = areas.people === "change" && areas.custody === "change";
  const contacts = mayAdd ? await getContacts({ personId: person.id }) : null;

  return (
    contacts?.status === "ready" &&
    (contacts.data.adults.length > 0 || ask === "add") && (
      <AddAdultButton
        hasContact={areas.contacts === "change"}
        name={person.name}
        personId={person.id}
        startsOpen={ask === "add"}
      />
    )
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

/** How a student does in what they were given. With nothing yet, whoever may gives them something from here. */
async function WorkPart({ read: { person } }: PartProps) {
  const { id: personId, student } = person;
  const classId = student.classes[0]?.id;

  const [t, learning, road] = await Promise.all([
    getExtracted(),
    getStudentLearning({ personId }),
    getWritingRoad({ personId }),
  ]);

  const hasLearning = learning.status === "ready" && learning.data.subjects.length > 0;
  const hasRoad = road.status === "ready" && road.data !== null;

  if (hasLearning || hasRoad) {
    return (
      <>
        <StudentLearning classId={classId} personId={personId} />
        <StudentWriting personId={personId} />
      </>
    );
  }

  const schoolClass = classId ? await getClass({ classId }) : null;

  const mayGive =
    schoolClass?.status === "ready" && schoolClass.data.hasLessons && schoolClass.data.may.giveWork;

  return (
    <CoverShelf>
      <SchoolCover
        actions={
          classId &&
          mayGive && (
            <EnterLink href={getGivePath({ classId, personIds: [personId] })} size="lg">
              {t({
                description: "[button] A teacher gives a class something to do.",
                message: "Give work",
              })}
            </EnterLink>
          )
        }
        ground="unwritten"
        picture={getKindPicture("theirWork")}
        title={t({
          description: "A student hasn't answered anything yet, so nobody can say how they do.",
          message: "No work yet",
        })}
      />
    </CoverShelf>
  );
}

function CanPart({ read: { person } }: PartProps) {
  return <FamilyCan personId={person.id} />;
}

const BODIES = {
  ai: AiPart,
  can: CanPart,
  class: ClassPart,
  contacts: ContactsPart,
  days: DaysPart,
  details: DetailsPart,
  family: FamilyPart,
  jobs: JobsPart,
  notes: NotesPart,
  records: RecordsPart,
  twin: TwinPart,
  work: WorkPart,
} as const satisfies Record<PagePart, React.ComponentType<PartProps>>;

/** What each page adds to or changes, by its title. */
const ACTIONS: Partial<Record<PagePart, React.ComponentType<PartProps>>> = {
  class: Move,
  days: Tell,
  family: AddAdultToFamily,
  notes: WriteNote,
};

export function PartAction({ part, ...props }: PartProps & { part: PagePart }) {
  const Action = ACTIONS[part];
  return Action ? <Action {...props} /> : null;
}

/** One part of somebody's page, whole. */
export function PartBody({ part, ...props }: PartProps & { part: PagePart }) {
  const Body = BODIES[part];
  return <Body {...props} />;
}
