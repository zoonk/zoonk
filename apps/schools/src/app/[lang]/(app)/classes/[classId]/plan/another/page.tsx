import { SignInGate } from "@/components/app/sign-in-gate";
import { AnotherField } from "@/components/class-plan/another-field";
import { OwnTopicCover } from "@/components/class-plan/own-topic-cover";
import { pickTrack } from "@/components/class-plan/pick-subject";
import { FoundItems } from "@/components/library/found-items";
import { ReadPage } from "@/components/library/page-skeleton";
import { TopicUnits } from "@/components/library/topic-units";
import { getSubjectPicture } from "@/components/look/kind-stickers";
import { ForTime } from "@/components/plan/for-time";
import { listFileClasses } from "@/lib/file-classes";
import { getGradeNames } from "@/lib/grade-names";
import { getAnotherTopicPath } from "@/lib/library-paths";
import { readClassPlan } from "@/lib/read-class-plan";
import { readDay, readId } from "@/lib/read-query";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getClassPlanPath, getNewPlanPath } from "@/lib/school-paths";
import { findInLibrary } from "@zoonk/core/schools/library/find-in-library";
import { readName } from "@zoonk/core/schools/places/read-name";
import { getEmptyTime } from "@zoonk/core/schools/teaching/plan-item";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { normalizeString } from "@zoonk/utils/string";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";

type Props = PageProps<"/[lang]/classes/[classId]/plan/another">;

const MOST = 8;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description: "[button] Picks something else for a class than what comes next.",
      message: "Another topic",
    }),
  };
}

/** What the class's year doesn't have: it goes back to an earlier grade's topic all the time. */
async function OtherGrades({
  hrefOf,
  inYear,
  school: { id: schoolId, place },
  subjectKey,
  typed,
}: {
  hrefOf: (itemId: string) => string;
  inYear: readonly string[];
  school: { id: string; place: string };
  subjectKey: string;
  typed: string;
}) {
  const [language, found] = await Promise.all([
    getAppLocale(),
    findInLibrary({ place, schoolId, subjectKey, typed }),
  ]);

  const known = new Set(inYear);

  const items =
    found.status === "ready" ? found.data.filter(({ id }) => !known.has(id)).slice(0, MOST) : [];

  return (
    items.length > 0 && (
      <FoundItems gradeNames={getGradeNames({ language, place })} hrefOf={hrefOf} items={items} />
    )
  );
}

/** What a class does on one of its times: a topic of its year, or whatever its teacher types. */
async function AnotherTopic(props: Props) {
  const [t, { classId, language, planned, query, seen }] = await Promise.all([
    getExtracted(),
    readClassPlan(props),
  ]);

  if (seen.status === "signedOut") {
    return <SignInGate next={getAnotherTopicPath({ classId })} />;
  }

  const { languages, may, name, schoolId } = readyOrMissing(seen);
  const plans = readyOrMissing(planned);
  const askedGrade = typeof query.grade === "string" ? query.grade : null;
  const track = pickTrack({ gradeKey: askedGrade, plans, subjectId: readId(query.class) });

  if (!may.plan || !track) {
    notFound();
  }

  const { classSubjectId, isOneOfSeveral, subjectKey } = track;
  const gradeKey = isOneOfSeveral ? track.gradeKey : null;

  const time = readyOrMissing(
    await getEmptyTime({
      asked: { day: readDay(query.day), slot: Number(query.slot) || undefined },
      classSubjectId,
      gradeKey,
    }),
  );

  const find = typeof query.find === "string" ? query.find.trim() : "";

  if (!time) {
    const subjectId = classSubjectId;

    return (
      <PlaceChildPage
        back={{ href: getClassPlanPath(classId, { gradeKey, subjectId }), label: name }}
        bar={
          query.day && (
            <BottomBar>
              <BottomBarActions>
                <EnterLink
                  href={getAnotherTopicPath({ classId, find, gradeKey, subjectId })}
                  size="lg"
                >
                  {t("Another time")}
                </EnterLink>
              </BottomBarActions>
            </BottomBar>
          )
        }
        title={
          query.day
            ? t("There’s already a plan at that time.")
            : t("This class has no empty time in the next weeks.")
        }
      >
        {find && <p>{find}</p>}
      </PlaceChildPage>
    );
  }

  const at = { day: time.day, gradeKey, slot: time.slot, subjectId: classSubjectId };
  const year = plans.year.find((one) => one.track === track);
  const all = year?.units.flatMap(({ items }) => items) ?? [];
  const words = normalizeString(find).split(" ");
  const school = plans.schools.find(({ id }) => id === schoolId);

  const shown = all
    .filter(({ code, isTaught, sessionId, title }) =>
      find
        ? words.every((word) => normalizeString(`${code ?? ""} ${title}`).includes(word))
        : !isTaught && sessionId === null,
    )
    .slice(0, MOST);

  return (
    <PlaceChildPage
      back={{
        href: getClassPlanPath(classId, { gradeKey, subjectId: classSubjectId }),
        label: t({
          description: "[noun] What a class is going to be taught.",
          id: "classPlan",
          message: "Plan",
        }),
      }}
      subtitle={<ForTime time={time} today={plans.today} />}
      title={t({
        description: "[question] Asks a teacher for a class's next topic. {name} is the class.",
        message: "What’s next for {name}?",
        values: { name },
      })}
    >
      <AnotherField
        at={{ ...at, classId }}
        classes={await listFileClasses({ classSubjectId, schoolId })}
        find={find}
        label={t("A topic or your own words")}
      >
        {shown.length > 0 && (
          <TopicUnits
            units={[
              {
                name: find
                  ? null
                  : t({
                      description:
                        "[heading] The topics a class has next. {subject} is Math or Science.",
                      message: "Next in {subject}",
                      values: {
                        subject: readName({
                          language,
                          languages: [...languages],
                          name: track.subjectName,
                        }),
                      },
                    }),
                topics: shown.map(({ code, id, isWritten, picture, title }) => ({
                  code,
                  href: getNewPlanPath({ ...at, itemId: id }),
                  id,
                  isTaught: false,
                  isWritten,
                  picture: picture ?? getSubjectPicture({ languages, subjectKey }),
                  title,
                })),
              },
            ]}
          />
        )}
        {find && school?.hasLessons && (
          <OtherGrades
            hrefOf={(itemId) => getNewPlanPath({ ...at, itemId })}
            inYear={all.map(({ id }) => id)}
            school={school}
            subjectKey={subjectKey}
            typed={find}
          />
        )}
        {find && (
          <OwnTopicCover
            className={name}
            classSubjectId={classSubjectId}
            gradeKey={gradeKey}
            time={time}
            title={find}
            today={plans.today}
          />
        )}
      </AnotherField>
    </PlaceChildPage>
  );
}

export default function AnotherTopicPage(props: Props) {
  return (
    <ReadPage from="classes">
      <AnotherTopic {...props} />
    </ReadPage>
  );
}
