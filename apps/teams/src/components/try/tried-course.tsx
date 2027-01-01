import { getTryLessonPath } from "@/lib/try-paths";
import { type SeenTry } from "@zoonk/core/teams/try/see-tried";
import { PictureCard, PictureCards } from "@zoonk/learn/_components/picture-card";
import { useExtracted } from "next-intl";
import { WhoseLaw } from "./whose-law";

type Course = Extract<SeenTry, { kind: "course" }>;

/** Null when every one of them opens. */
function useUnwritten({ lessons, source }: Course): string | null {
  const t = useExtracted();

  if (lessons.length > 0 && lessons.every(({ id }) => id !== null)) {
    return null;
  }

  if (source === "law") {
    return t({
      description:
        "Over the lessons of a course on a law whose lessons we haven't finished writing.",
      message: "We’re still writing these lessons.",
    });
  }

  if (source === "library") {
    return t({
      description: "Over the lessons of one of our courses, when some of them aren't written yet.",
      message: "We write what’s missing when you give it to your team.",
    });
  }

  return t({
    description: "Over the lessons a new course would have, before anybody wrote them.",
    message:
      "We write it for your team, from what you write, your documents or official sources. You read it before anybody gets it.",
  });
}

export function TriedCourse({ need, ...course }: Course & { need: string }) {
  const unwritten = useUnwritten(course);

  return (
    <div className="flex flex-col gap-6">
      {course.source === "law" && <WhoseLaw cardId={course.cardId} />}
      {unwritten && <p className="text-reading leading-relaxed text-balance">{unwritten}</p>}
      {course.lessons.length > 0 && (
        <PictureCards>
          {course.lessons.map(({ id, picture, title }, index) => (
            <PictureCard
              // oxlint-disable-next-line react/no-array-index-key -- Two lessons can have one name, and the list never moves.
              key={index}
              open={id ? { href: getTryLessonPath(id, need) } : undefined}
              picture={picture}
              state={id ? "ready" : "waiting"}
              title={title}
            />
          ))}
        </PictureCards>
      )}
    </div>
  );
}
