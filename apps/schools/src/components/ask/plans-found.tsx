import { PlannedCards } from "@/components/class-plan/planned-cards";
import { Door, Doors } from "@/components/look/doors";
import { getSubjectPicture } from "@/components/look/kind-stickers";
import { getNewPlanPath } from "@/lib/library-paths";
import { showNearDay } from "@/lib/school-clock";
import { type PlansAnswer } from "@zoonk/core/schools/ask/query-answer";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";

/** What a class does next, or the next day it has nothing, over the plans themselves. */
export function PlansFound({
  answer: { classNames, coming, free, query, suggested, today },
}: {
  answer: PlansAnswer;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const [next] = free;
  const isFree = query.kind === "nextFree";

  const nextFree = next
    ? t({
        description: "{day} is the next day a class has nothing planned, such as “tomorrow”.",
        message: "Next free class: {day}",
        values: { day: showNearDay({ day: next.time.day, locale, today }) },
      })
    : t({
        description: "Every class of the next weeks has a plan.",
        message: "No free class soon",
      });

  const planned = t({
    description: "How many classes a teacher has planned.",
    message:
      "{count, plural, =0 {Nothing planned yet} one {# class planned} other {# classes planned}}",
    values: { count: coming.length },
  });

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-1">
        <h2 className="text-2xl font-semibold tracking-tight text-balance">
          {isFree ? nextFree : planned}
        </h2>
        <p className="text-muted-foreground text-sm">{classNames.join(", ")}</p>
      </div>
      {!isFree && coming.length > 0 && (
        <PlannedCards
          lineOf={
            classNames.length > 1
              ? Object.fromEntries(coming.map(({ plan, track }) => [plan.id, track.className]))
              : undefined
          }
          plans={coming}
          today={today}
        />
      )}
      {suggested.length > 0 && (
        <Doors>
          {suggested.map(({ item, time, track }) => (
            <Door
              key={`${track.classSubjectId}:${track.gradeKey}:${item.id}`}
              open={{
                href: getNewPlanPath({
                  day: time?.day,
                  gradeKey: track.isOneOfSeveral ? track.gradeKey : null,
                  itemId: item.id,
                  slot: time?.slot,
                  subjectId: track.classSubjectId,
                }),
              }}
              picture={item.picture ?? getSubjectPicture({ subjectKey: track.subjectKey })}
              title={item.title}
            >
              {[track.className, time && showNearDay({ day: time.day, locale, today })]
                .filter(Boolean)
                .join(", ")}
            </Door>
          ))}
        </Doors>
      )}
    </div>
  );
}
