import { useExtracted } from "next-intl";
import { TextLine } from "./drawing-parts";

const ANSWER = [92, 100, 64] as const;

/** A doubt asked on the question itself, and the tutor's answer in lines nobody has to read. */
export function AskCard({
  tutor,
}: {
  /** The tutor's face, sized by its place. */
  tutor: React.ReactNode;
}) {
  const t = useExtracted();

  return (
    <div className="flex flex-col gap-[0.85em] p-[1.1em]">
      <span className="bg-muted w-fit self-end rounded-[1em] rounded-ee-[0.3em] px-[1em] py-[0.6em] leading-[1.35em] font-medium">
        {t({
          description:
            "What a learner asks a tutor about the question they just got wrong, as short as it can be.",
          message: "Why isn’t it this one?",
        })}
      </span>
      <span className="flex items-start gap-[0.7em]">
        <span className="w-[2.8em] shrink-0">{tutor}</span>
        <span className="flex flex-1 flex-col gap-[0.65em] pt-[0.7em]">
          {ANSWER.map((width) => (
            <TextLine key={width} width={width} />
          ))}
        </span>
      </span>
    </div>
  );
}
