import { SchoolLine } from "@/components/family/school-line";
import { getSentMessagePath, getTalkPath } from "@/lib/family-paths";
import { type ListedTalk } from "@zoonk/core/schools/messages/list-talks";
import { type MySchool } from "@zoonk/core/schools/schools/my-schools";
import {
  CURRENT_ROW_CLASS,
  ListGroup,
  ListRowContent,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { ClassCircle } from "../look/class-circle";
import { AudienceName } from "./audience-name";
import { LastWhen, LastWords } from "./last-said";
import { TalkName } from "./talk-name";

/** The other person, a class for a message to many, or the school when it wrote itself. */
function Who({
  school,
  talk: { audience, name, withId },
}: {
  school: MySchool | undefined;
  talk: Pick<ListedTalk, "audience" | "name" | "withId">;
}) {
  if (name && withId) {
    return <PersonFace isNamed person={{ id: withId, name }} size={48} />;
  }

  return audience?.className ? (
    <ClassCircle isNamed name={audience.className} size={48} />
  ) : (
    <CompanyMark
      className="size-12"
      color={school?.color}
      logo={school?.crestUrl}
      name={school?.name ?? ""}
    />
  );
}

const NOBODY: ReadonlySet<string> = new Set();

/** Everyone this person is writing with, the last one first: what was said last, by whom and when. */
export function TalkList({
  currentId,
  schools,
  talks,
  teacherIds = NOBODY,
}: {
  /** The one open beside it. */
  currentId?: string;
  schools: readonly MySchool[];
  talks: readonly ListedTalk[];
  /** Whoever teaches a child of whoever is reading. Only a family has any. */
  teacherIds?: ReadonlySet<string>;
}) {
  const isSeveral = new Set(talks.map(({ schoolId }) => schoolId)).size > 1;

  return (
    <ListGroup>
      {talks.map((talk) => {
        const {
          at,
          audience,
          children,
          id,
          isMine,
          isNew,
          language,
          name,
          schoolId,
          withId,
          words,
        } = talk;

        const school = schools.find((one) => one.id === schoolId);
        const isTeacher = withId !== null && teacherIds.has(withId);
        const relation = talk.relation ?? (isTeacher ? "teacher" : null);

        return (
          <ListRowLink
            aria-current={currentId === id ? "page" : undefined}
            className={currentId === id ? CURRENT_ROW_CLASS : undefined}
            href={audience ? getSentMessagePath(id) : getTalkPath(id)}
            key={id}
          >
            <ListRowLeading>
              <Who school={school} talk={talk} />
            </ListRowLeading>
            <ListRowContent>
              <ListRowTitle>
                {audience && <AudienceName audience={audience} />}
                {!audience && name && (
                  <TalkName aboutChildren={children} name={name} relation={relation} />
                )}
                {!audience && !name && school?.name}
              </ListRowTitle>
              <span className="flex min-w-0 flex-col gap-0.5">
                <LastWords
                  isMine={isMine && !audience}
                  isNew={isNew}
                  language={language}
                  words={words}
                />
                {isSeveral && <SchoolLine isInRow school={school} />}
              </span>
            </ListRowContent>
            <LastWhen at={at} isNew={isNew} timeZone={school?.timeZone ?? "UTC"} />
          </ListRowLink>
        );
      })}
    </ListGroup>
  );
}
