import { getGivePath } from "@/lib/school-paths";
import { type TextToRead } from "@zoonk/core/schools/reading/reading-texts";
import { pictureColumns } from "@zoonk/learn/_components/picture-columns";
import { LearnLink } from "@zoonk/learn/learn-link";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";

const STEPS = 5;

/** In rem: two pages on a phone, and four or five where there's room. */
const LEAST = 10;

/** Enough of a text for a small page. */
const OPENING = 160;

/** Where a text sits between the easiest and the hardest of the ones here. */
function toStep({ level, levels }: { level: number; levels: readonly number[] }): number {
  const [least, most] = [Math.min(...levels), Math.max(...levels)];
  return most === least ? 1 : 1 + Math.round(((level - least) / (most - least)) * (STEPS - 1));
}

function Difficulty({ step }: { step: number }) {
  const t = useExtracted();

  return (
    <span className="flex items-center gap-1">
      <span className="sr-only">
        {t({
          description: "How hard a text is to read, 1 the easiest.",
          message: "Difficulty {step, number} of {steps, number}",
          values: { step, steps: STEPS },
        })}
      </span>
      {Array.from({ length: STEPS }, (_, index) => (
        <span
          aria-hidden="true"
          className={cn(
            "h-1.5 w-3 rounded-full forced-color-adjust-none",
            index < step ? "bg-foreground" : "bg-surface-3",
          )}
          key={index}
        />
      ))}
    </span>
  );
}

/** What a class could read aloud, the easiest first, each as the page it opens with. */
export function TextList({
  classId,
  dueOn,
  personIds,
  subjectId,
  texts,
}: {
  classId: string;
  /** Whom the teacher came here for. */
  dueOn?: string | null;
  personIds: readonly string[];
  subjectId: string;
  texts: readonly TextToRead[];
}) {
  const t = useExtracted();
  const levels = texts.map(({ level }) => level);

  if (texts.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        {t({
          description: "No text to read aloud exists in the class's language and age.",
          message: "No texts for this class yet",
        })}
      </p>
    );
  }

  return (
    <ul className="grid gap-3 sm:gap-4" style={pictureColumns({ least: LEAST })}>
      {texts.map(({ id, language, level, text, title }) => (
        <li className="flex" key={id}>
          <LearnLink
            className="bg-muted/60 hover:bg-muted focus-visible:ring-ring/50 press flex w-full flex-col items-center gap-3 rounded-xl p-3 pb-4 text-center outline-none focus-visible:ring-[3px] sm:p-4"
            href={getGivePath({ classId, dueOn, personIds, subjectId, textId: id })}
          >
            <span
              aria-hidden="true"
              className="bg-background text-muted-foreground h-32 w-full overflow-hidden rounded-lg mask-b-from-60% px-3.5 py-3 text-start text-sm leading-5"
              lang={language}
            >
              {text.slice(0, OPENING)}
            </span>
            <span className="flex flex-1 flex-col items-center gap-2">
              <span
                className="text-sm leading-5 font-medium text-balance wrap-anywhere"
                lang={language}
              >
                {title}
              </span>
              <span className="mt-auto">
                <Difficulty step={toStep({ level, levels })} />
              </span>
            </span>
          </LearnLink>
        </li>
      ))}
    </ul>
  );
}
