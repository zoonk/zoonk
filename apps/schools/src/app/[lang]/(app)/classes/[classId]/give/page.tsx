import { SignInGate } from "@/components/app/sign-in-gate";
import { WaitingPage } from "@/components/app/waiting-page";
import { TextList } from "@/components/reading/text-list";
import { GiveMenu } from "@/components/work/give-menu";
import { GiveWork } from "@/components/work/give-work";
import { readId } from "@/lib/read-query";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getClassWorkPath, getGivePath, getPiecePath } from "@/lib/school-paths";
import { getClass } from "@zoonk/core/schools/day/get-day";
import { getSharedTask } from "@zoonk/core/schools/library/shared-tasks";
import { getRubrics, getTextsToGive } from "@zoonk/core/schools/work/get-texts-to-give";
import { getGiveMenu, getToGive } from "@zoonk/core/schools/work/get-to-give";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/classes/[classId]/give">;

const MAKES = ["file", "writing"] as const;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description: "[button] A teacher gives a class something to do.",
      message: "Give work",
    }),
  };
}

/** One thing about to be given, with whom it's for and by when. What isn't there opens what else there is for them. */
async function GiveOne({
  classId,
  classSubjectId,
  forIds,
  lessonId,
  make,
  skillId,
  taskId,
  textId,
}: {
  classId: string;
  classSubjectId: string;
  /** Whom the teacher came here for, by person. */
  forIds: string[];
  lessonId: string | undefined;
  make: (typeof MAKES)[number] | undefined;
  skillId: string | undefined;
  /** Something of the library's to write. */
  taskId: string | undefined;
  /** Something to read aloud. */
  textId: string | undefined;
}) {
  const task = taskId ? ((await getSharedTask(taskId)) ?? notFound()) : null;
  const makes = task ? "writing" : (make ?? null);

  const [t, toGive, rubrics] = await Promise.all([
    getExtracted(),
    getToGive({ classSubjectId, lessonId, personIds: forIds, skillId, textId }),
    makes === "writing" ? getRubrics({ classSubjectId }) : null,
  ]);

  const given = readyOrMissing(toGive) ?? notFound();

  if (!given.what && !makes) {
    return redirect({
      href: getGivePath({ classId, personIds: forIds, subjectId: classSubjectId }),
      locale: await getAppLocale(),
    });
  }

  const readAloud = textId && {
    href: getGivePath({ classId, make: "readAloud", subjectId: classSubjectId }),
    label: t({ description: "[noun] A text a child reads out loud.", message: "Reading aloud" }),
  };

  const fromLibrary = task && {
    href: getPiecePath({ itemId: task.itemId, piece: "writing", subjectId: classSubjectId }),
    label: task.content.title,
  };

  return (
    <GiveWork
      back={
        readAloud ||
        fromLibrary || {
          href: getGivePath({ classId, subjectId: classSubjectId }),
          label: t("Give work"),
        }
      }
      classId={classId}
      classSubjectId={classSubjectId}
      forIds={forIds}
      given={given}
      key={`${lessonId}:${skillId}:${textId}:${taskId}:${make}`}
      make={makes}
      rubrics={rubrics && readyOrMissing(rubrics)}
      task={task?.content ?? null}
    />
  );
}

async function Give({ params, searchParams }: Props) {
  const [t, { classId }, query] = await Promise.all([getExtracted(), params, searchParams]);
  const seen = await getClass({ classId });

  if (seen.status === "signedOut") {
    return <SignInGate next={getGivePath({ classId })} />;
  }

  const { hasLessons, name, ...schoolClass } = readyOrMissing(seen);
  const subjects = schoolClass.subjects.filter(({ mayGiveWork }) => mayGiveWork);
  const asked = readId(query.subject);

  const { id: classSubjectId } =
    subjects.find(({ id }) => id === asked) ?? subjects[0] ?? notFound();

  const [lessonId, skillId] = [readId(query.lesson), readId(query.skill)];
  const textId = readId(query.text);
  const taskId = readId(query.task);

  const forIds =
    typeof query.for === "string" ? query.for.split(",").filter((id) => isUuid(id)) : [];

  const make = MAKES.find((one) => one === query.make);

  if (query.make === "readAloud" && !textId) {
    const texts = readyOrMissing(await getTextsToGive({ classSubjectId })) ?? notFound();

    return (
      <PlaceChildPage
        back={{ href: getGivePath({ classId, subjectId: classSubjectId }), label: t("Give work") }}
        title={t({
          description: "[noun] A text a child reads out loud.",
          message: "Reading aloud",
        })}
      >
        <TextList classId={classId} subjectId={classSubjectId} texts={texts} />
      </PlaceChildPage>
    );
  }

  if (!(lessonId || skillId || make || taskId || textId)) {
    const menu = readyOrMissing(await getGiveMenu({ classSubjectId })) ?? notFound();

    return (
      <PlaceChildPage
        back={{ href: getClassWorkPath(classId), label: name }}
        title={hasLessons ? t("Give work") : t("New test")}
      >
        <GiveMenu
          classId={classId}
          current={classSubjectId}
          menu={menu}
          personIds={forIds}
          subjects={subjects}
        />
      </PlaceChildPage>
    );
  }

  return (
    <GiveOne {...{ classId, classSubjectId, forIds, lessonId, make, skillId, taskId, textId }} />
  );
}

export default function GivePage(props: Props) {
  return (
    <Suspense fallback={<WaitingPage from="today" />}>
      <Give {...props} />
    </Suspense>
  );
}
