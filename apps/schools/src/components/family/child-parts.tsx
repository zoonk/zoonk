import { getChildPath, getReportPath } from "@/lib/family-paths";
import { getReport, getTeachers } from "@zoonk/core/schools/families/get-family";
import { type FamilyChild } from "@zoonk/core/schools/families/list-children";
import { getTalks } from "@zoonk/core/schools/messages/get-messages";
import { getNotes } from "@zoonk/core/schools/notes/get-notes";
import { readName } from "@zoonk/core/schools/places/read-name";
import { getSchoolWords } from "@zoonk/core/schools/schools/get-school-words";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { ChartNoAxesColumnIcon, ContactRoundIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { TermMarks } from "../marks/term-marks";
import { StudentDays } from "../student/student-days";
import { StudentNotes } from "../student/student-notes";
import { SaidAway } from "./said-away";
import { ShownPage } from "./shown-page";
import { TellAbsence } from "./tell-absence";
import { WhoToWrite } from "./who-to-write";

/** What a teacher wrote for the family too. */
async function Notes({ name, personId }: { name: string; personId: string }) {
  const answer = await getNotes({ personId });

  return answer.status === "ready" && answer.data.notes.length > 0 ? (
    <StudentNotes {...answer.data} canWrite={false} name={name} personId={personId} />
  ) : null;
}

/** The newest term's marks, and a press away what each teacher wrote and the paper. */
async function Marks({ child: { id, name, schoolId } }: { child: FamilyChild }) {
  const [t, language, report] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    getReport({ personId: id }),
  ]);

  const shared = report.status === "ready" ? report.data : null;

  if (!shared) {
    return null;
  }

  const words = (await getSchoolWords({ language, schoolId })) ?? shared.paper.words;
  const [term] = shared.terms;

  const more = (
    <ListRowLink href={getReportPath(id)}>
      <ListRowIcon>
        <ChartNoAxesColumnIcon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>
          {t({
            description: "The title of a family's page with how their child is doing at school.",
            message: "How {name} is doing",
            values: { name },
          })}
        </ListRowTitle>
      </ListRowContent>
    </ListRowLink>
  );

  return term ? (
    <TermMarks shared={shared} term={term} words={words}>
      {more}
    </TermMarks>
  ) : (
    <ListGroup>{more}</ListGroup>
  );
}

const NONE: ReadonlySet<string> = new Set();

type ChildProps = {
  child: FamilyChild;
  /** The questions the page asks already, over all this. */
  shown?: ReadonlySet<string>;
  timeZone: string;
};

/** Everyone at this child's school the family already talks with, then the teachers it could write to. */
async function Conversations({ child, shown = NONE, timeZone }: ChildProps) {
  const [locale, talks, teachers] = await Promise.all([
    getAppLocale(),
    getTalks(),
    getTeachers({ personId: child.id }),
  ]);

  const about =
    talks.status === "ready"
      ? talks.data.flatMap((talk) =>
          talk.childIds.includes(child.id) && talk.withId !== null && !shown.has(talk.id)
            ? [{ ...talk, withId: talk.withId }]
            : [],
        )
      : [];

  return (
    <WhoToWrite
      personId={child.id}
      timeZone={timeZone}
      teachers={
        teachers.status === "ready"
          ? teachers.data.map(({ subject, ...teacher }) => ({
              ...teacher,
              subject:
                subject &&
                readName({ language: locale, languages: child.languages, name: subject }),
            }))
          : []
      }
      written={[...Map.groupBy(about, ({ withId }) => withId)].flatMap(([id, [last]]) =>
        last
          ? [
              {
                at: last.at,
                id,
                initials: last.initials ?? "",
                isMine: last.isMine,
                isNew: last.isNew,
                language: last.language,
                name: last.name ?? "",
                talkId: last.id,
                words: last.words,
              },
            ]
          : [],
      )}
    />
  );
}

/** What a parent comes to know of one child: the days, the marks, who to write to and what the school has of them. */
export async function ChildParts({ child, shown, timeZone }: ChildProps) {
  const t = await getExtracted();
  const { id, name, nextClassDay, saidAway, today } = child;

  return (
    <>
      <StudentDays personId={id}>
        {nextClassDay && (
          <div className="flex flex-col sm:items-start">
            <TellAbsence firstDay={nextClassDay} name={name} personId={id} today={today.day} />
          </div>
        )}
        {saidAway.length > 0 && <SaidAway days={saidAway} personId={id} today={today.day} />}
      </StudentDays>
      <Marks child={child} />
      <ShownPage personId={id} />
      <Notes name={name} personId={id} />
      <Conversations child={child} shown={shown} timeZone={timeZone} />
      <ListGroup>
        <ListRowLink href={`${getChildPath(id)}/family`}>
          <ListRowIcon>
            <ContactRoundIcon aria-hidden="true" />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{t("Your family")}</ListRowTitle>
          </ListRowContent>
        </ListRowLink>
      </ListGroup>
    </>
  );
}
