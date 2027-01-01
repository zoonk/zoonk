"use client";

import { useCourseRefusals } from "@/components/courses/use-refusals";
import { type WritingCost, useWritingPrice } from "@/components/courses/writing-price";
import { useLanguageInSentence } from "@/components/given/given-title";
import { SettleCard } from "@/components/look/settle-card";
import { useChange } from "@/components/use-change";
import { addWordsLanguageAction } from "@/lib/actions/training-actions";
import { type WordsGap } from "@zoonk/core/teams/languages/words-gap";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { FaceStack } from "@zoonk/learn/_components/person-face";
import { getFirstName } from "@zoonk/utils/first-name";
import { type SupportedLocale, isValidLocale } from "@zoonk/utils/locale";
import { useExtracted } from "next-intl";
import { FACES, type Obstacle } from "./find-obstacle";
import { AskState } from "./law-picks";
import { ScheduleCard } from "./law-schedule";
import { OtherPlace } from "./other-place";
import { type PartRow, type Requirement } from "./part-words";
import { useAskParts } from "./use-ask-parts";
import { useOtherLanguageWords } from "./use-other-language-words";
import { useWhyAsked } from "./use-why-asked";
import { WORDS_IN_TRANSLATIONS } from "./words-price";

type InTraining = { company: string; required: Pick<Requirement, "id" | "part"> };
type Reader = WordsGap["readers"][number];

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
  const [first] = rows;
  const isPerson = first.id === "answerer" || first.id === "otherAnswerer";

  return (
    <>
      <SettleCard
        line={
          isPerson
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
          {isPerson
            ? t({
                description: "A button. Picks the person who answers questions about a course.",
                message: "Pick somebody",
              })
            : t({
                description:
                  "A button. Opens the field for what a company has to say of its own, such as its policy.",
                message: "Add it",
              })}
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

function OtherLanguage({
  company,
  cost,
  gap,
  reader,
  required,
}: InTraining & { cost: WritingCost | null; gap: WordsGap; reader: Reader }) {
  const t = useExtracted();
  const { what, who } = useOtherLanguageWords();
  const nameOf = useLanguageInSentence();
  const { ids, language, names, people, state } = reader;

  const about = {
    picture: (
      <FaceStack
        count={people}
        isNamed
        most={FACES}
        people={ids.slice(0, FACES).map((id, index) => ({ id, name: names[index] ?? "" }))}
        size={people === 1 ? FACE_ALONE : FACE_BESIDE}
      />
    ),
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
