import { QuestionTitle } from "@zoonk/learn/_components/question-title";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { cn } from "@zoonk/ui/lib/utils";
import { DrawnIcon } from "./drawn-icon";
import { type Situation } from "./situation";

function Asked({
  arrives,
  iconRef,
  isShown,
  situation: { ask, icon, text },
}: {
  arrives: boolean;
  iconRef: React.Ref<HTMLSpanElement>;
  isShown: boolean;
  situation: Situation;
}) {
  return (
    <div
      aria-hidden={!isShown || undefined}
      className={cn(
        "col-start-1 row-start-1 flex flex-col gap-2.5 [@media(height<41rem)]:gap-1",
        !isShown && "invisible",
      )}
    >
      <div className="flex items-center gap-3" data-slot={isShown ? "drawn-situation" : undefined}>
        <span
          className={cn(
            "-ms-0.5 shrink-0",
            arrives && "animate-settle [animation-delay:var(--transition-duration-quick)]",
          )}
          ref={isShown ? iconRef : undefined}
        >
          <DrawnIcon className="size-14 [@media(height<41rem)]:size-10" name={icon} size={56} />
        </span>
        <p className="min-w-0 text-lg leading-snug wrap-break-word [@media(height<41rem)]:text-base">
          <LessonRichText text={text} />
        </p>
      </div>
      <QuestionTitle text={ask} />
    </div>
  );
}

/**
 * What's asked about is part of the page, since only an answer can be pressed. Every situation keeps
 * its room, so the answers hold still from one to the next.
 */
export function AskedSituation({
  arrives,
  iconRef,
  shownId,
  situations,
}: {
  arrives: boolean;
  iconRef: React.Ref<HTMLSpanElement>;
  shownId?: string;
  situations: readonly Situation[];
}) {
  return (
    <div className="grid">
      {situations.map((situation) => {
        const isShown = situation.id === shownId;

        return (
          <Asked
            arrives={arrives && isShown}
            iconRef={iconRef}
            isShown={isShown}
            key={situation.id}
            situation={situation}
          />
        );
      })}
    </div>
  );
}
