import { SignInGate } from "@/components/app/sign-in-gate";
import { AnotherField } from "@/components/class-plan/another-field";
import { OwnTopicCover } from "@/components/class-plan/own-topic-cover";
import { pickTrack } from "@/components/class-plan/pick-subject";
import { ReadPage } from "@/components/library/page-skeleton";
import { TopicUnits } from "@/components/library/topic-units";
import { getSubjectPicture } from "@/components/look/kind-stickers";
import { listFileClasses } from "@/lib/file-classes";
import { getAnotherTopicPath } from "@/lib/library-paths";
import { readDay, readId } from "@/lib/read-query";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { showNearDay } from "@/lib/school-clock";
import { getClassPlanPath, getNewPlanPath } from "@/lib/school-paths";
import { getClass } from "@zoonk/core/schools/day/get-day";
import { readName } from "@zoonk/core/schools/places/read-name";
import { getPlanList } from "@zoonk/core/schools/teaching/get-plan-list";
import { getEmptyTime } from "@zoonk/core/schools/teaching/plan-item";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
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

/** What a class does on one of its times: a topic of its year, or whatever its teacher types. */
async function AnotherTopic({ params, searchParams }: Props) {
  const [t, language, { classId: asked }, query] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    params,
    searchParams,
  ]);

  const classId = readId(asked) ?? notFound();
  const [seen, answer] = await Promise.all([getClass({ classId }), getPlanList({ classId })]);

  if (seen.status === "signedOut") {
    return <SignInGate next={getAnotherTopicPath({ classId })} />;
  }

  const { languages, may, name, schoolId } = readyOrMissing(seen);
  const plans = readyOrMissing(answer);
  const askedGrade = typeof query.grade === "string" ? query.grade : null;
  const track = pickTrack({ gradeKey: askedGrade, plans, subjectId: readId(query.class) });

  if (!may.plan || !track) {
    notFound();
  }

  const { classSubjectId, isOneOfSeveral, subjectKey } = track;
  const gradeKey = isOneOfSeveral ? track.gradeKey : null;

  const time =
    readyOrMissing(
      await getEmptyTime({
        asked: { day: readDay(query.day), slot: Number(query.slot) || undefined },
        classSubjectId,
        gradeKey,
      }),
    ) ?? notFound();

  const find = typeof query.find === "string" ? query.find.trim() : "";
  const at = { day: time.day, gradeKey, slot: time.slot, subjectId: classSubjectId };
  const year = plans.year.find((one) => one.track === track);
  const all = year?.units.flatMap(({ items }) => items) ?? [];
  const words = normalizeString(find).split(" ");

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
      title={t({
        description:
          "[question] What a class will have on a day. {name} is the class and {day} is tomorrow or Friday.",
        message: "What’s {name} doing on {day}?",
        values: { day: showNearDay({ day: time.day, locale: language, today: plans.today }), name },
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
                topics: shown.map(({ id, isWritten, picture, title }) => ({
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
