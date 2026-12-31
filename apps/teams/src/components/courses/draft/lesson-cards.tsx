import { PracticeFace } from "@/components/look/practice-face";
import { getLessonEditPath, getLessonTryPath, getSituationPath } from "@/lib/training-paths";
import {
  PictureCard,
  PictureCards,
  type PictureState,
} from "@zoonk/learn/_components/picture-card";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { CircleAlertIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type Writing } from "../is-on-its-way";
import { type SeenEdition, type SeenTraining } from "../seen-training";

const STATES: Record<Writing, PictureState> = {
  asTheyGo: "ready",
  empty: "waiting",
  failed: "waiting",
  notStarted: "waiting",
  writing: "making",
  written: "ready",
};

/** Fewer than these would be cards as wide as the page. */
const LEAST_TO_FILL = 3;

type OfCourse = { company: string; trainingId: string };

function FailedMark() {
  const t = useExtracted();
  return <CircleAlertIcon aria-label={t("Couldn’t be written")} className="text-warning size-4" />;
}

/** One people can take opens as they'll get it. Anything else opens where it's written. */
function LessonCard({
  lesson: { id: lessonId, picture, title, writing },
  ...ofCourse
}: OfCourse & { lesson: SeenEdition["lessons"][number] }) {
  const isWaiting = writing === "writing" || writing === "notStarted";
  const toPath = writing === "written" ? getLessonTryPath : getLessonEditPath;

  return (
    <PictureCard
      mark={writing === "failed" && <FailedMark />}
      open={isWaiting ? undefined : { href: toPath({ ...ofCourse, lessonId }) }}
      picture={picture}
      state={STATES[writing]}
      title={title}
    />
  );
}

function PracticeCard({
  situation: { id: situationId, isTested, person, picture, title },
  ...ofCourse
}: OfCourse & { situation: NonNullable<SeenTraining["situation"]> }) {
  const t = useExtracted();

  return (
    <PictureCard
      art={person && <PracticeFace person={person} size="88cqw" />}
      ground="conversation"
      open={{ href: getSituationPath({ ...ofCourse, situationId }) }}
      picture={picture}
      title={title}
    >
      {!isTested && t("Draft")}
    </PictureCard>
  );
}

function TestCard({
  test: { id: lessonId, isPlaced, title, writing },
  ...ofCourse
}: OfCourse & { test: NonNullable<SeenTraining["test"]> }) {
  const t = useExtracted();
  const isWritten = writing === "written";

  return (
    <PictureCard
      mark={writing === "failed" && <FailedMark />}
      open={isWritten ? { href: getLessonEditPath({ ...ofCourse, lessonId }) } : undefined}
      picture={getSticker("exam paper")}
      state={writing === "notStarted" ? "making" : STATES[writing]}
      title={title}
    >
      {isWritten && !isPlaced && t("To read")}
    </PictureCard>
  );
}

/** What a course holds, in the order people meet it: gray until it's written, then in color. */
export function LessonCards({
  add,
  company,
  training: { editions, id: trainingId, situation, test },
}: {
  /** The last card, which adds something else. */
  add?: React.ReactNode;
  company: string;
  training: SeenTraining;
}) {
  const ofCourse = { company, trainingId };
  const { chapters = [], lessons = [] } = editions[0] ?? {};
  const taught = lessons.filter(({ id }) => id !== test?.id);

  const parts = chapters.length > 1 ? chapters : [{ id: null, title: null }];

  const others = [situation, test, add].filter(Boolean).length;

  return parts.map(({ id, title }, place) => (
    <section className="flex flex-col gap-4" key={id}>
      {title && <h3 className="text-sm font-semibold">{title}</h3>}
      <PictureCards fill={parts.length === 1 && taught.length + others >= LEAST_TO_FILL}>
        {place === 0 && situation && <PracticeCard situation={situation} {...ofCourse} />}
        {taught
          .filter(({ chapterId }) => id === null || chapterId === id)
          .map((lesson) => (
            <LessonCard key={lesson.id} lesson={lesson} {...ofCourse} />
          ))}
        {place === parts.length - 1 && (
          <>
            {test && <TestCard test={test} {...ofCourse} />}
            {add}
          </>
        )}
      </PictureCards>
    </section>
  ));
}
