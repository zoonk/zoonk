import { useSuggestedWords } from "@/components/results/suggested-words";
import { getDraftPath, getProposalPath, getStillRightPath } from "@/lib/training-paths";
import { type DecisionOf } from "@zoonk/core/teams/results/decision-contract";
import { CourseChip } from "@zoonk/learn/_components/course-cover";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { SparklesIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { StillRightButton } from "./entry-buttons";
import { MainLink, OtherLink, drawPicture } from "./item-parts";
import { type OnHome } from "./on-home";
import { type QueueItem } from "./queue-item";
import { useReadWords } from "./use-read-words";

/** What an AI asks for has no picture of its own until somebody says yes. */
const PROPOSED_STICKERS = {
  course: null,
  give: "backpack",
  lessons: null,
  path: "calendar",
  reminder: "bell",
  situation: "speech bubble",
} as const satisfies Record<
  DecisionOf<"proposal">["what"],
  Parameters<typeof getSticker>[0] | null
>;

export function useCourseItems({ company, ground }: OnHome) {
  const t = useExtracted();
  const read = useReadWords();
  const suggested = useSuggestedWords();

  const draft = (
    <CourseChip>
      {t({ description: "[draft-status] Nobody said yes to it yet.", message: "Draft" })}
    </CourseChip>
  );

  return {
    draft: ({ id, picture, title }: DecisionOf<"draft">): QueueItem => {
      const href = getDraftPath({ company, trainingId: id });

      return {
        ...drawPicture(picture, { ground, held: true }),
        actions: <MainLink href={href}>{read}</MainLink>,
        href,
        key: id,
        mark: draft,
        tag: draft,
        title,
      };
    },
    proposal: ({ id, title, via, what }: DecisionOf<"proposal">): QueueItem => {
      const href = getProposalPath({ company, proposalId: id });
      const sticker = PROPOSED_STICKERS[what];
      const isWritten = what === "course" || what === "lessons" || what === "situation";

      const by = (
        <span className="inline-flex items-center gap-1.5">
          <SparklesIcon aria-hidden="true" className="size-3.5 shrink-0" />
          {t({
            description:
              "Under a course or a practice an AI made for a company. {tool} is that AI, such as Claude.",
            message: "{tool} wrote it",
            values: {
              tool:
                via ??
                t({
                  description:
                    "Starts “Your AI suggests a course”, when nobody knows which AI it is.",
                  message: "Your AI",
                }),
            },
          })}
        </span>
      );

      const words = suggested({ count: 1, kind: what, via });

      return {
        ...drawPicture(sticker && getSticker(sticker), { ground, held: true }),
        actions: <MainLink href={href}>{read}</MainLink>,
        href,
        key: id,
        line: isWritten && title ? by : title,
        mark: isWritten && title ? by : undefined,
        title: isWritten && title ? title : words,
      };
    },
    stillRight: ({ id, picture, title }: DecisionOf<"stillRight">): QueueItem => ({
      ...drawPicture(picture, { ground }),
      actions: (
        <>
          <OtherLink href={getStillRightPath({ company, trainingId: id })}>{read}</OtherLink>
          <StillRightButton
            company={company}
            settled={t({
              description:
                "After somebody said what a course teaches is still true. {title} is the course.",
              message: "“{title}” stays as it is",
              values: { title },
            })}
            trainingId={id}
          />
        </>
      ),
      key: id,
      title: t({
        description:
          "Asks whether what a course teaches is still how the company does it. {title} is the course.",
        message: "Is “{title}” still right?",
        values: { title },
      }),
    }),
  };
}
