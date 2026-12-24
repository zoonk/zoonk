import { SignInGate } from "@/components/app/sign-in-gate";
import { TextList } from "@/components/reading/text-list";
import { ListSkeleton } from "@/components/student-app/list-skeleton";
import { GiveMenu } from "@/components/work/give-menu";
import { GiveWork } from "@/components/work/give-work";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getClassWorkPath, getGivePath, getPiecePath } from "@/lib/school-paths";
import { getClass } from "@zoonk/core/schools/day/get-day";
import { getSharedTask } from "@zoonk/core/schools/library/shared-tasks";
import {
  getGiveMenu,
  getRubrics,
  getTextsToGive,
  getToGive,
} from "@zoonk/core/schools/work/get-to-give";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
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

function readId(value: string | string[] | undefined): string | undefined {
  return typeof value === "string" && isUuid(value) ? value : undefined;
}

/** One thing about to be given, with whom it's for and by when. */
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
      given={readyOrMissing(toGive) ?? notFound()}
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

  const { may, name, subjects } = readyOrMissing(seen);
  const asked = readId(query.subject);
  const subject = subjects.find(({ id }) => id === asked) ?? subjects[0];

  if (!may.giveWork || !subject) {
    notFound();
  }

  const classSubjectId = subject.id;
  const [lessonId, skillId] = [readId(query.lesson), readId(query.skill)];
  const textId = readId(query.text);
  const taskId = readId(query.task);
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
        title={t("Give work")}
      >
        <GiveMenu classId={classId} current={classSubjectId} menu={menu} subjects={subjects} />
      </PlaceChildPage>
    );
  }

  const forIds =
    typeof query.for === "string" ? query.for.split(",").filter((id) => isUuid(id)) : [];

  return (
    <GiveOne {...{ classId, classSubjectId, forIds, lessonId, make, skillId, taskId, textId }} />
  );
}

export default async function GivePage(props: Props) {
  const t = await getExtracted();

  return (
    <Suspense
      fallback={
        <PlaceChildPage back={{ href: "/today", label: t("Today") }} title={<PendingTitle />}>
          <ListSkeleton />
        </PlaceChildPage>
      }
    >
      <Give {...props} />
    </Suspense>
  );
}
