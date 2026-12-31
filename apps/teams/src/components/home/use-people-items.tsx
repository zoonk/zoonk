import { useDayWords } from "@/components/given/day";
import { useLanguageInSentence } from "@/components/given/given-title";
import { toFacePerson } from "@/components/look/to-face-person";
import { useOtherLanguageWords } from "@/components/required/use-other-language-words";
import { getShownPath } from "@/lib/lead-paths";
import { OTHER_LANGUAGES_ID, getRequirementPath } from "@/lib/required-paths";
import { type DecisionOf } from "@zoonk/core/teams/results/decision-contract";
import { type QueueEntry } from "@zoonk/core/teams/today/order-queue";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { getFirstName } from "@zoonk/utils/first-name";
import { useExtracted, useFormatter } from "next-intl";
import { NewPersonButtons, PlanButton } from "./entry-buttons";
import { MainLink, drawPeople, drawPicture } from "./item-parts";
import { JoinButtons } from "./join-buttons";
import { type OnHome } from "./on-home";
import { type QueueItem } from "./queue-item";
import { useDoneWords } from "./use-done-words";

const MOST_NAMED = 2;

export function useJoinItem({ company, ground }: OnHome) {
  const t = useExtracted();
  const format = useFormatter();

  return ({ people }: DecisionOf<"join">): QueueItem => {
    const count = people.length;
    const isNamed = count <= MOST_NAMED;

    return {
      ...drawPeople(people, ground),
      actions: <JoinButtons company={company} people={people} />,
      key: "join",
      line: isNamed ? format.list(people.map(({ email }) => email)) : undefined,
      title: isNamed
        ? t("{count, plural, one {{names} wants to join} other {{names} want to join}}", {
            count,
            names: format.list(people.map(({ name }) => getFirstName(name))),
          })
        : t("{count, plural, one {# person wants to join} other {# people want to join}}", {
            count,
          }),
    };
  };
}

export function useLanguageItem({ company, ground }: OnHome) {
  const t = useExtracted();
  const nameOf = useLanguageInSentence();
  const { what, who } = useOtherLanguageWords();

  return ({ gap, id }: DecisionOf<"otherLanguage">): QueueItem => {
    const { hasPolicy, readers } = gap;
    const names = readers.flatMap((reader) => reader.names);
    const count = readers.reduce((sum, { people }) => sum + people, 0);
    const [reader, ...others] = readers;
    const name = names[0] ?? "";
    const href = `${getRequirementPath(company, id)}#${OTHER_LANGUAGES_ID}`;

    return {
      ...drawPeople(
        names.map((one) => ({ id: one, name: one })),
        ground,
      ),
      actions: (
        <MainLink href={href}>
          {reader && others.length === 0
            ? t({
                description:
                  "A button. Leads to having a company's policy written in another language. {language} is that one, such as Spanish.",
                message: "Write it in {language}",
                values: { language: nameOf(reader.language) },
              })
            : t({ description: "A button. Opens what a page names.", message: "Open" })}
        </MainLink>
      ),
      href,
      key: `language:${id}`,
      line: (
        <>
          {readers
            .slice(0, 1)
            .map((one) => who(one))
            .join("")}
          {". "}
          {what(gap)}
        </>
      ),
      title: hasPolicy
        ? t({
            description:
              "People at a company read another language than the policy they have to sign. {name} is the first name of the only one.",
            message:
              "{count, plural, one {{name} can’t read your policy} other {# people can’t read your policy}}",
            values: { count, name: getFirstName(name) },
          })
        : t({
            description:
              "People at a company read another language than what it wrote for them. {name} is the first name of the only one.",
            message:
              "{count, plural, one {{name} can’t read what you wrote} other {# people can’t read what you wrote}}",
            values: { count, name: getFirstName(name) },
          }),
    };
  };
}

export function useShownItem({ company, ground }: OnHome) {
  const t = useExtracted();

  return ({ from, id, title }: DecisionOf<"shown">): QueueItem => {
    const href = getShownPath({ company, from: "team", shownId: id });

    return {
      ...drawPeople([toFacePerson(from)], ground),
      actions: (
        <MainLink href={href}>
          {t({
            description: "A button. Opens a practice somebody wants to show.",
            message: "See it",
          })}
        </MainLink>
      ),
      href,
      key: id,
      line: title,
      title: t({
        description:
          "Somebody picked a practice to show to whoever leads them. {name} is that person.",
        message: "{name} wants to show you a practice",
        values: { name: getFirstName(from.name) },
      }),
    };
  };
}

type EntryOf<Kind extends QueueEntry["kind"]> = Extract<QueueEntry, { kind: Kind }>;

export function useNewPersonItem({ company, ground, today }: OnHome) {
  const t = useExtracted();
  const toDay = useDayWords(today);
  const toDone = useDoneWords();

  return ({
    dueOn,
    isBefore,
    kind,
    look,
    personId,
    personName,
    title,
    workId,
  }: EntryOf<"newPerson">["row"]): QueueItem => {
    const name = getFirstName(personName);

    return {
      ...drawPeople([toFacePerson({ id: personId, look, name: personName })], ground),
      actions: (
        <NewPersonButtons
          asks={kind === "say"}
          company={company}
          settled={toDone(title)}
          workId={workId}
        />
      ),
      key: workId,
      line: isBefore
        ? t({
            description:
              "Under something to do for a new person before they come. {name} is that person, and {day} the day to have it done by, such as Friday.",
            message: "For {name}, who starts soon. By {day}",
            values: { day: toDay(dueOn, "sentence"), name },
          })
        : t({
            description:
              "Under something somebody does with a new person at work, such as “Coffee together”, or for them, such as “Order a headset”. {name} is the new person.",
            message: "{isWith, select, yes {With {name}, who’s new} other {For {name}, who’s new}}",
            values: { isWith: kind === "do" ? "no" : "yes", name },
          }),
      mark: name,
      title,
    };
  };
}

/** People who are in as soon as the company pays. */
export function usePlanItem({ ground }: OnHome) {
  const t = useExtracted();

  return ({ count }: DecisionOf<"plan">): QueueItem => ({
    ...drawPicture(getSticker("key"), { ground }),
    actions: <PlanButton />,
    key: "plan",
    title: t(
      "{count, plural, one {# person gets in once your plan starts} other {# people get in once your plan starts}}",
      { count },
    ),
  });
}
