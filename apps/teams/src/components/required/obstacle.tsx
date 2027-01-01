"use client";

import { TryAgain } from "@/components/courses/try-again";
import { useCourseRefusals } from "@/components/courses/use-refusals";
import { type WritingCost, useWritingPrice } from "@/components/courses/writing-price";
import { useLanguageInSentence } from "@/components/given/given-title";
import { SettleCard } from "@/components/look/settle-card";
import { toFacePerson } from "@/components/look/to-face-person";
import { useNames } from "@/components/people/use-names";
import { useChange } from "@/components/use-change";
import { addWordsLanguageAction, writeAgainAction } from "@/lib/actions/training-actions";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { LessonPicture } from "@zoonk/learn/_components/lesson-picture";
import { FaceStack } from "@zoonk/learn/_components/person-face";
import { getFirstName } from "@zoonk/utils/first-name";
import { type SupportedLocale, isValidLocale } from "@zoonk/utils/locale";
import { useExtracted } from "next-intl";
import { FACES, type Obstacle } from "./find-obstacle";
import { AskState } from "./law-picks";
import { ScheduleCard } from "./law-schedule";
import { OtherPlace } from "./other-place";
import { type PartRow, type Requirement } from "./part-words";
import { TaskPicture } from "./task-row";
import { getTaskPicture, isPerson, useAddWords } from "./use-add-words";
import { useAskParts } from "./use-ask-parts";
import { useOtherLanguageWords } from "./use-other-language-words";
import { useWhyAsked } from "./use-why-asked";
import { WORDS_IN_TRANSLATIONS } from "./words-price";

type InTraining = { company: string; required: Pick<Requirement, "id" | "part"> };

const FACE_ALONE = 56;
const FACE_BESIDE = 40;

/** What nobody can take the course without, or what its law wants before it. */
function MissingPart({
  company,
  required: { id: trainingId, part },
  rows,
}: InTraining & { rows: readonly [PartRow, ...PartRow[]] }) {
  const t = useExtracted();
  const whyAsked = useWhyAsked();
  const { ask, sheet } = useAskParts({ company, part, rows, trainingId });
  const addWords = useAddWords();
  const [first] = rows;

  return (
    <>
      <SettleCard
        picture={<TaskPicture name={getTaskPicture(first)} />}
        line={
          isPerson(first)
            ? t({
                description:
                  "Under “Who answers questions”, on the page of a course that can't be given before the company says who.",
                message: "People need somebody to ask before they start.",
              })
            : whyAsked(first)
        }
        title={first.label}
      >
        <EnterButton
          onClick={() =>
            ask(() => {
              /* Each answer is saved as it's given. */
            })
          }
          size="lg"
        >
          {addWords(first)}
        </EnterButton>
      </SettleCard>
      {sheet}
    </>
  );
}

function WriteIt({
  company,
  cost,
  language,
  trainingId,
  ...card
}: Pick<React.ComponentProps<typeof SettleCard>, "picture" | "title"> & {
  company: string;
  cost: WritingCost;
  language: SupportedLocale;
  trainingId: string;
}) {
  const t = useExtracted();
  const nameOf = useLanguageInSentence();
  const refusals = useCourseRefusals();
  const toPrice = useWritingPrice(cost);
  const { change, pending } = useChange();

  return (
    <SettleCard
      amount={
        cost.kind === "company"
          ? toPrice(WORDS_IN_TRANSLATIONS, { isTranslation: true })
          : undefined
      }
      {...card}
    >
      <EnterButton
        busy={pending}
        onClick={() =>
          change(() => addWordsLanguageAction(company, { language, trainingId }), { refusals })
        }
        size="lg"
      >
        {t({
          description:
            "A button. Has a course written in a language some people read. {language} is that language.",
          message: "Write it in {language}",
          values: { language: nameOf(language) },
        })}
      </EnterButton>
    </SettleCard>
  );
}

function Faces({
  count,
  faces,
}: {
  count: number;
  faces: Extract<Obstacle, { kind: "language" }>["faces"];
}) {
  return (
    <FaceStack
      count={count}
      isNamed
      most={FACES}
      people={faces.map((person) => toFacePerson(person))}
      size={count === 1 ? FACE_ALONE : FACE_BESIDE}
    />
  );
}

function OtherLanguage({
  company,
  cost,
  faces,
  gap,
  reader,
  required,
}: InTraining & { cost: WritingCost | null } & Extract<Obstacle, { kind: "language" }>) {
  const t = useExtracted();
  const { what, who } = useOtherLanguageWords();
  const nameOf = useLanguageInSentence();
  const { language, names, people, state } = reader;

  const about = {
    picture: <Faces count={people} faces={faces} />,
    title: t({
      description:
        "Two sentences: {who} is “Rosa reads Spanish” and {what} is “Your policy is in English”.",
      message: "{who}. {what}.",
      values: {
        what: what(gap),
        who: who({ ...reader, names: names.map((name) => getFirstName(name)) }),
      },
    }),
  };

  return state === "missing" && cost && isValidLocale(language) ? (
    <WriteIt
      company={company}
      cost={cost}
      language={language}
      trainingId={required.id}
      {...about}
    />
  ) : (
    <SettleCard
      line={
        state === "onItsWay" &&
        t({
          description:
            "After “Your policy is in English”: it's being written in {language}, which some people read.",
          message: "It’s being written in {language}.",
          values: { language: nameOf(language) },
        })
      }
      {...about}
    >
      {null}
    </SettleCard>
  );
}

/** Writing it again is on us, as it was the first time, so its button says no price. */
function WriteAgain({
  company,
  required: { id: trainingId },
  ...card
}: InTraining & Pick<React.ComponentProps<typeof SettleCard>, "picture" | "title">) {
  return (
    <SettleCard {...card}>
      <TryAgain ask={() => writeAgainAction(company, { trainingId })} size="lg" />
    </SettleCard>
  );
}

function FailedLessons({
  lessons,
  ...training
}: InTraining & Extract<Obstacle, { kind: "failed" }>) {
  const t = useExtracted();
  const picture = lessons[0]?.picture;

  return (
    <WriteAgain
      picture={
        picture && (
          <LessonPicture className="size-14 shrink-0" picture={picture} size={FACE_ALONE} />
        )
      }
      title={t({
        description:
          "Over a button that writes them again, on the page of a course some of whose lessons an AI failed to write.",
        message:
          "{count, plural, one {# lesson couldn’t be written} other {# lessons couldn’t be written}}",
        values: { count: lessons.length },
      })}
      {...training}
    />
  );
}

function FailedLanguage({
  faces,
  reader: { language, names, people },
  ...training
}: InTraining & Extract<Obstacle, { kind: "failedLanguage" }>) {
  const t = useExtracted();
  const toNames = useNames();
  const nameOf = useLanguageInSentence();

  return (
    <WriteAgain
      picture={<Faces count={people} faces={faces} />}
      title={t({
        description:
          "Over a button that writes it again: a course couldn't be written in the language some people at a company read, and they have it in another. {names} is one name or more, {language} a language, such as Spanish.",
        message:
          "{count, plural, one {{names}’s {language} isn’t ready} other {{language} for {names} isn’t ready}}",
        values: {
          count: people,
          language: nameOf(language),
          names: toNames(names.map((name) => getFirstName(name))),
        },
      })}
      {...training}
    />
  );
}

/** The one thing in somebody's way, with the way round it. */
export function ObstacleCard({
  company,
  cost,
  obstacle,
  required,
}: InTraining & {
  /** Null for whoever may not have anything written. */
  cost: WritingCost | null;
  obstacle: Obstacle;
}) {
  switch (obstacle.kind) {
    case "failed":
      return <FailedLessons company={company} required={required} {...obstacle} />;
    case "failedLanguage":
      return <FailedLanguage company={company} required={required} {...obstacle} />;
    case "language":
      return <OtherLanguage company={company} cost={cost} required={required} {...obstacle} />;
    case "part":
      return <MissingPart company={company} required={required} rows={obstacle.rows} />;
    case "place":
      return <OtherPlace company={company} notForHere={obstacle.notForHere} />;
    case "schedule":
      return (
        <ScheduleCard company={company} schedules={obstacle.schedules} trainingId={required.id} />
      );
    case "state":
      return <AskState company={company} country={obstacle.country} isElsewhere={false} />;
    default:
      return obstacle satisfies never;
  }
}
