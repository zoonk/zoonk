import { type LessonNote } from "@zoonk/core/brands/draft-asks/contract";
import { getLeftOut } from "@zoonk/core/brands/draft-asks/get-draft-asks";
import { getExtracted } from "next-intl/server";

/** What our AI left out of the company's material, each with why, for whoever publishes the lesson. */
export async function LeftOut({ draftId }: { draftId: string }) {
  const [t, notes] = await Promise.all([getExtracted(), getLeftOut({ id: draftId })]);

  if (notes.length === 0) {
    return null;
  }

  const reasons: Record<LessonNote["reason"], string> = {
    aside: t({
      description: "Why code on a company's page isn't in its lesson: it's an example, not a step.",
      message: "An example",
    }),
    earlier: t({
      description:
        "Why code on a company's page isn't in its lesson: the same file is there, as it is at the end.",
      message: "An earlier version",
    }),
    optional: t({
      description: "Why code on a company's page isn't in its lesson: people can skip it.",
      message: "People can skip it",
    }),
    otherWay: t({
      description:
        "Why a command on a company's page isn't in its lesson: it does the same as one that is.",
      message: "Another way to do it",
    }),
    unsaid: t({
      description:
        "Beside a command or a file of a company's page that our AI left out of its lesson without saying why.",
      message: "Check if people need it",
    }),
    versionControl: t({
      description: "Why a command on a company's page isn't in its lesson: it only saves to Git.",
      message: "Saving to Git",
    }),
  };

  return (
    <details
      className="text-muted-foreground max-w-column mt-10 w-full text-sm"
      open={notes.some(({ reason }) => reason === "unsaid")}
    >
      <summary className="focus-visible:ring-ring/50 cursor-pointer rounded-sm outline-none focus-visible:ring-[3px]">
        {t({
          description:
            "Opens what our AI left out of the company's pages when it wrote a lesson. {count} is how many commands and files.",
          message: "Left out of this lesson: {count, number}",
          values: { count: notes.length },
        })}
      </summary>
      <ul className="mt-3 flex flex-col gap-2">
        {notes.map(({ name, reason, text }, index) => (
          // oxlint-disable-next-line react/no-array-index-key -- The same line can be left out twice, and the list never changes.
          <li className="flex flex-wrap items-baseline justify-between gap-x-4" key={index}>
            <code className="text-foreground min-w-0 truncate font-mono">{name || text}</code>
            <span>{reasons[reason]}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}
