import { useExtracted } from "next-intl";
import { TextLine } from "./drawing-parts";

const ANSWER = [92, 100, 64] as const;

export function AskCard({ tutor }: { tutor: React.ReactNode }) {
  const t = useExtracted();

  return (
    <div className="flex flex-col gap-3.5 p-4">
      <span className="bg-muted w-fit self-end rounded-2xl px-4 py-2.5 leading-snug font-medium">
        {t({
          description:
            "What a learner asks a tutor about the question they just got wrong, as short as it can be.",
          message: "Why isn’t it this one?",
        })}
      </span>
      <span className="flex items-start gap-3">
        <span className="w-12 shrink-0">{tutor}</span>
        <span className="flex flex-1 flex-col gap-2.5 pt-3">
          {ANSWER.map((width) => (
            <TextLine key={width} width={width} />
          ))}
        </span>
      </span>
    </div>
  );
}
