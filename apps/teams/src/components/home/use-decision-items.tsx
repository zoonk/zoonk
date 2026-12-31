import { useDayWords } from "@/components/given/day";
import { useLanguageInSentence } from "@/components/given/given-title";
import { toFacePerson } from "@/components/look/to-face-person";
import { useOtherLanguageWords } from "@/components/required/use-other-language-words";
import { useSuggestedWords } from "@/components/results/suggested-words";
import { getShownPath } from "@/lib/lead-paths";
import {
  OTHER_LANGUAGES_ID,
  getClassPath,
  getRequiredPath,
  getRequirementPath,
} from "@/lib/required-paths";
import {
  getDraftPath,
  getNotePath,
  getProposalPath,
  getStillRightPath,
} from "@/lib/training-paths";
import { type Decision } from "@zoonk/core/teams/results/see-home";
import { type Ground } from "@zoonk/learn/_components/ground";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { latest } from "@zoonk/utils/calendar-day";
import { getFirstName } from "@zoonk/utils/first-name";
import { SparklesIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { PlanButton, StillRightButton } from "./entry-buttons";
import {
  DayMark,
  MainLink,
  OtherLink,
  drawPeople,
  drawPicture,
  drawPractice,
} from "./item-parts";
import { JoinButtons } from "./join-buttons";
import { type QueueItem } from "./queue-item";

export type OnHome = { company: string; ground: Ground; today: Date };

type DecisionOf<Kind extends Decision["kind"]> = Extract<Decision, { kind: Kind }>;

const MOST_NAMED = 2;

function useWords() {
  const t = useExtracted();

  return {
    open: t({ description: "A button. Opens what a page names.", message: "Open" }),
    read: t({ description: "A button. Opens an answer or a draft to read.", message: "Read it" }),
  };
}

function useJoinItem({ company, ground }: OnHome) {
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

function useLanguageItem({ company, ground }: OnHome) {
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

function useNoteItem({ company, ground }: OnHome) {
  const t = useExtracted();
  const { read } = useWords();

  return ({ from, id, isWrong, title, words }: DecisionOf<"note">): QueueItem => {
    const href = getNotePath({ company, noteId: id });

    return {
      ...(from
        ? drawPeople([toFacePerson(from)], ground)
        : drawPicture(getSticker("speech bubble"), { ground })),
      actions: <MainLink href={href}>{read}</MainLink>,
      href,
      key: id,
      line: words,
      title:
        isWrong && title
          ? t({
              description:
                "Somebody says a course teaches something that isn't how their company does it. {title} is the course.",
              message: "Something’s wrong in “{title}”",
              values: { title },
            })
          : t({
              description: "Somebody asked a colleague a question. {name} is who asked.",
              message: "{isNamed, select, yes {{name} asked you something} other {Somebody asked you something}}",
              values: { isNamed: from ? "yes" : "no", name: from ? getFirstName(from.name) : "" },
            }),
    };
  };
}

function useShownItem({ company, ground }: OnHome) {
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

function useRequiredItems({ company, today }: OnHome) {
  const t = useExtracted();
  const format = useFormatter();
  const toDay = useDayWords(today);
  const { open } = useWords();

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
            "Under a training only a person can teach. {day} is the day people need it by, such as Friday or January 7.",
          message: "Somebody teaches it, by {day}",
          values: { day: toDay(dueOn, "sentence") },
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
        actions: <MainLink href={href}>{open}</MainLink>,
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

function useCourseItems({ company, ground }: OnHome) {
  const t = useExtracted();
  const { read } = useWords();
  const suggested = useSuggestedWords();

  const draft = t({ description: "[draft-status] Nobody said yes to it yet.", message: "Draft" });

  return {
    draft: ({ id, picture, title }: DecisionOf<"draft">): QueueItem => {
      const href = getDraftPath({ company, trainingId: id });

      return {
        ...drawPicture(picture, { ground, held: true }),
        actions: <MainLink href={href}>{read}</MainLink>,
        href,
        key: id,
        line: draft,
        mark: draft,
        title,
      };
    },
    proposal: ({ id, title, via, what }: DecisionOf<"proposal">): QueueItem => {
      const href = getProposalPath({ company, proposalId: id });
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
        ...drawPicture(getSticker(what === "path" ? "calendar" : what === "reminder" ? "bell" : "open book"), {
          ground,
          held: true,
        }),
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

/** What waits for somebody by what they are at the company. */
export function useDecisionItem(onHome: OnHome): (decision: Decision) => QueueItem {
  const t = useExtracted();
  const toJoin = useJoinItem(onHome);
  const toLanguage = useLanguageItem(onHome);
  const toNote = useNoteItem(onHome);
  const toShown = useShownItem(onHome);
  const required = useRequiredItems(onHome);
  const courses = useCourseItems(onHome);

  return (decision) => {
    switch (decision.kind) {
      case "join":
        return toJoin(decision);
      case "plan":
        return {
          ...drawPicture(getSticker("key"), { ground: onHome.ground }),
          actions: <PlanButton />,
          key: "plan",
          title: t(
            "{count, plural, one {# person gets in once your plan starts} other {# people get in once your plan starts}}",
            { count: decision.count },
          ),
        };
      case "otherLanguage":
        return toLanguage(decision);
      case "note":
        return toNote(decision);
      case "shown":
        return toShown(decision);
      case "class":
        return required.class(decision);
      case "signatures":
        return required.signatures(decision);
      case "yourPart":
        return required.yourPart(decision);
      case "stillRight":
        return courses.stillRight(decision);
      case "draft":
        return courses.draft(decision);
      case "proposal":
        return courses.proposal(decision);
      default:
        return decision satisfies never;
    }
  };
}
