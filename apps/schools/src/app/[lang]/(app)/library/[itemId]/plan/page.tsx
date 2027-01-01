import { SignInGate } from "@/components/app/sign-in-gate";
import { ReadPage } from "@/components/library/page-skeleton";
import { UseIt } from "@/components/library/use-it";
import { getSubjectPicture } from "@/components/look/kind-stickers";
import { SchoolCover } from "@/components/look/school-cover";
import { readDay, readId } from "@/lib/read-query";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getClassPlanPath, getItemPath, getNewPlanPath } from "@/lib/school-paths";
import { getClassToPlan, pickEmptyTime } from "@zoonk/core/schools/teaching/plan-item";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";

type Props = PageProps<"/[lang]/library/[itemId]/plan">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Lesson plan") };
}

/** A topic about to go on a class's calendar. With our library that's the topic's own page. */
async function TopicForClass({ params, searchParams }: Props) {
  const [{ itemId: askedItem }, query] = await Promise.all([params, searchParams]);
  const itemId = readId(askedItem) ?? notFound();
  const subjectId = readId(query.class) ?? notFound();
  const gradeKey = typeof query.grade === "string" ? query.grade : null;
  const asked = { day: readDay(query.day), slot: Number(query.slot) || undefined };
  const answer = await getClassToPlan({ classSubjectId: subjectId, gradeKey, itemId });

  if (answer.status === "signedOut") {
    return <SignInGate next={getNewPlanPath({ ...asked, gradeKey, itemId, subjectId })} />;
  }

  const { class: schoolClass, item } = readyOrMissing(answer);
  const { classId, className, hasLessons, languages, subjectKey, times } = schoolClass;

  if (hasLessons) {
    return redirect({
      href: getItemPath({ ...asked, gradeKey, itemId, subjectId }),
      locale: await getAppLocale(),
    });
  }

  const there = times.find((time) => time.itemId === itemId);

  return (
    <PlaceChildPage
      back={{ href: getClassPlanPath(classId, { gradeKey, subjectId }), label: className }}
      header={
        <CoverShelf>
          <SchoolCover
            actions={
              <UseIt
                asked={asked}
                classes={[
                  {
                    className,
                    classSubjectId: subjectId,
                    gradeKey,
                    plannedDay: there?.day ?? null,
                    plannedId: null,
                    time: pickEmptyTime({ asked, times }),
                  },
                ]}
                isNew={false}
                itemId={itemId}
                timeZone={null}
              />
            }
            isPageTitle
            line={item.code}
            picture={item.picture ?? getSubjectPicture({ languages, subjectKey })}
            title={item.title}
          />
        </CoverShelf>
      }
    />
  );
}

export default function NewPlanPage(props: Props) {
  return (
    <ReadPage from="library">
      <TopicForClass {...props} />
    </ReadPage>
  );
}
