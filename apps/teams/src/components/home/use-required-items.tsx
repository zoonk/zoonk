import { useDueValues, useDueWords } from "@/components/given/day";
import { getClassPath, getRequiredPath, getRequirementPath } from "@/lib/required-paths";
import { type DecisionOf } from "@zoonk/core/teams/results/decision-contract";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { latest } from "@zoonk/utils/calendar-day";
import { useExtracted, useFormatter } from "next-intl";
import { DayMark, MainLink, drawPicture } from "./item-parts";
import { type OnHome } from "./on-home";
import { type QueueItem } from "./queue-item";

export function useRequiredItems({ company, today }: OnHome) {
  const t = useExtracted();
  const format = useFormatter();
  const toDay = useDueWords(today);
  const toDue = useDueValues(today);

  return {
    class: ({ dueOn, id, picture, title }: DecisionOf<"class">): QueueItem => {
      const href = getClassPath({ by: latest(dueOn, today), company, trainingId: id });

      return {
        ...drawPicture(picture),
        actions: (
          <MainLink href={href}>
            {t({
              description: "A button. Writes down who was taught something in person, and when.",
              message: "Record a class",
            })}
          </MainLink>
        ),
        href,
        key: id,
        line: t({
          description:
            "Under a training only a person can teach. {day} is the day people need it by, a weekday such as “Friday” or a date such as “January 15”. “By today” is when it's due, never “so far”.",
          message: "Somebody teaches it, {isToday, select, yes {by today} other {by {day}}}",
          values: toDue(dueOn),
        }),
        mark: <DayMark>{toDay(dueOn)}</DayMark>,
        title,
      };
    },
    signatures: ({ count, trainings }: DecisionOf<"signatures">): QueueItem => {
      const [only, ...others] = trainings;

      const href =
        only && others.length === 0
          ? getRequirementPath(company, only.id)
          : getRequiredPath(company);

      return {
        ...drawPicture(getSticker("contract")),
        actions: (
          <MainLink href={href}>
            {t({ description: "[open-action] Opens what a page names.", message: "Open" })}
          </MainLink>
        ),
        href,
        key: "signatures",
        line: format.list(trainings.map(({ title }) => title)),
        title: t({
          description:
            "On the first page of whoever runs training: people who took it and whose signature isn't there yet, on a screen or on paper.",
          message: "{count, plural, one {# signature missing} other {# signatures missing}}",
          values: { count },
        }),
      };
    },
    yourPart: ({ id, left, picture, title }: DecisionOf<"yourPart">): QueueItem => {
      const href = getRequirementPath(company, id);

      return {
        ...drawPicture(picture),
        actions: (
          <MainLink href={href}>
            {t({
              description: "A button. Opens what only the company can write about a training.",
              message: "Fill it in",
            })}
          </MainLink>
        ),
        href,
        key: id,
        line: t({
          description:
            "Beside a law's course that can't be given yet: how many things only the company can say, such as its policy.",
          message: "{count, plural, one {# thing to fill in} other {# things to fill in}}",
          values: { count: left },
        }),
        title: t({
          description:
            "A training a law asks for waits for what only the company can say, such as its own policy. {title} is the training.",
          message: "“{title}” needs your rules",
          values: { title },
        }),
      };
    },
  };
}
