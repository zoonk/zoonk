import { useDueValues } from "@/components/given/day";
import { useLanguageInSentence } from "@/components/given/given-title";
import { toFacePerson } from "@/components/look/to-face-person";
import { useJoinWords } from "@/components/people/use-join-words";
import { useOtherLanguageWords } from "@/components/required/use-other-language-words";
import { getShownPath } from "@/lib/lead-paths";
import { OTHER_LANGUAGES_ID, getRequirementPath } from "@/lib/required-paths";
import { type DecisionOf } from "@zoonk/core/teams/results/decision-contract";
import { type QueueEntry } from "@zoonk/core/teams/today/order-queue";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { getFirstName } from "@zoonk/utils/first-name";
import { useExtracted, useFormatter } from "next-intl";
import { NewPersonButtons, PlanButton } from "./entry-buttons";
import { HomeJoinButtons } from "./home-join-buttons";
import { MainLink, drawPeople, drawPicture } from "./item-parts";
import { type OnHome } from "./on-home";
import { type QueueItem } from "./queue-item";
import { useDoneWords } from "./use-done-words";

export function useJoinItem({ company, ground }: OnHome) {
  const toWords = useJoinWords();

  return ({ people }: DecisionOf<"join">): QueueItem => ({
    ...drawPeople(people, ground),
    ...toWords(people),
    actions: <HomeJoinButtons company={company} people={people} />,
    key: "join",
  });
}

export function useLanguageItem({ company, ground }: OnHome) {
  const t = useExtracted();
  const nameOf = useLanguageInSentence();
  const format = useFormatter();
  const { who } = useOtherLanguageWords();

  return ({ gap, id, people }: DecisionOf<"otherLanguage">): QueueItem => {
    const { hasPolicy, readers } = gap;
    const [reader, ...others] = readers;

    const languages = format.list(
      readers.map(({ language }) => nameOf(language)),
      { type: "disjunction" },
    );

    const href = `${getRequirementPath(company, id)}#${OTHER_LANGUAGES_ID}`;

    return {
      ...drawPeople(
        people.map((person) => toFacePerson(person)),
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
            : t({ description: "[open-action] Opens what a page names.", message: "Open" })}
        </MainLink>
      ),
      href,
      key: `language:${id}`,
      line: readers
        .map((one) => who({ ...one, names: one.names.map((name) => getFirstName(name)) }))
        .join(". "),
      title: hasPolicy
        ? t({
            description:
              "On Home, beside the faces of whoever reads it: the policy a company asks its people to sign isn't in their language. {languages} is one language or more, such as “Spanish or Portuguese”.",
            message: "Your policy isn’t in {languages}",
            values: { languages },
          })
        : t({
            description:
              "On Home, beside the faces of whoever reads it: what a company wrote for its people isn't in their language. {languages} is one language or more, such as “Spanish or Portuguese”.",
            message: "What you wrote isn’t in {languages}",
            values: { languages },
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
            description: "[see-work] A button. Opens a practice somebody wants to show.",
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
  const toDue = useDueValues(today);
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
              "Under something to do for a new person before they come. {name} is that person, and {day} the day to have it done by, a weekday such as “Friday” or a date such as “January 15”.",
            message:
              "For {name}, who starts soon. {isToday, select, yes {For today} other {By {day}}}",
            values: { ...toDue(dueOn), name },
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
