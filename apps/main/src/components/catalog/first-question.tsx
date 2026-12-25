import { NoSessionNote } from "@/components/public/no-account-note";
import {
  getSecondaryStartControlClassName,
  getStartControlClassName,
} from "@/components/public/public-start";
import { type PublicLibraryLesson } from "@zoonk/core/library/lessons/get-public-library-lesson";
import { Eyebrow } from "@zoonk/learn/_components/eyebrow";
import { QuestionTitle } from "@zoonk/learn/_components/question-title";
import { RichTextBlocks } from "@zoonk/learn/rich-text/rich-text-blocks";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { withOrigin } from "@zoonk/learner-web/lib/lessons/lesson-origin";
import { DISCLOSURE_ANSWER_CLASS } from "@zoonk/ui/components/disclosure";
import { LineMarker } from "@zoonk/ui/components/line-marker";
import { cn } from "@zoonk/ui/lib/utils";
import { getSentenceSpace } from "@zoonk/utils/locale";
import { CirclePlayIcon, DicesIcon, SparklesIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { type ReactNode } from "react";
import { LessonProgressSwitch } from "./course-progress";
import { FirstScreenChoices } from "./first-screen-choices";

type FirstChoiceScreen = Extract<
  NonNullable<PublicLibraryLesson["firstScreen"]>,
  { kind: "choice" }
>;

function StartNote({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p
      className={cn(
        "text-muted-foreground text-compact mt-5 flex gap-3 leading-snug sm:text-sm",
        className,
      )}
    >
      <LineMarker>
        <CirclePlayIcon aria-hidden="true" className="size-4" />
      </LineMarker>
      <span>{children}</span>
    </p>
  );
}

type FirstQuestionProps = {
  lessonId: string;
  origin: string;
  playerPath: string;
  screen: FirstChoiceScreen;
};

/** Inside "Try a lesson" the card's own chip says what this is. */
async function QuestionScreen({
  lessonId,
  origin,
  playerPath,
  screen,
  titled,
}: FirstQuestionProps & { titled: boolean }) {
  const t = await getExtracted();
  const space = getSentenceSpace(await getAppLocale());
  const Icon = screen.guess ? DicesIcon : SparklesIcon;

  return (
    <>
      {titled && (
        <Eyebrow icon={<Icon aria-hidden="true" />}>
          {screen.guess
            ? t({
                description:
                  "Chip above the lesson's opening question, which the learner answers before being taught. Guesses are never scored.",
                message: "Just a guess, it doesn’t count",
              })
            : t("Quick question")}
        </Eyebrow>
      )}

      {screen.context && (
        <RichTextBlocks
          className="text-muted-foreground text-reading mt-3 leading-relaxed sm:text-base"
          text={screen.context}
        />
      )}

      <QuestionTitle className="mt-2 mb-4" heading={false} text={screen.question} />

      <FirstScreenChoices
        action={playerPath}
        lessonId={lessonId}
        options={screen.options}
        origin={origin}
        question={screen.question}
      />

      <StartNote>
        {t("Your answer starts the lesson.")}
        {space}
        <NoSessionNote>{t("No account needed.")}</NoSessionNote>
      </StartNote>
    </>
  );
}

async function ContinueLesson({ href, secondary }: { href: string; secondary: boolean }) {
  const t = await getExtracted();
  const label = t("Continue the lesson");

  return (
    <>
      <p className={cn(DISCLOSURE_ANSWER_CLASS, "mb-5")}>
        {t("You’ve started this lesson. It picks up where you left off.")}
      </p>

      {secondary ? (
        <a
          className={cn(getSecondaryStartControlClassName(), "sm:w-auto sm:self-start")}
          href={href}
        >
          {label}
        </a>
      ) : (
        <a className={getStartControlClassName("w-full sm:w-auto sm:self-start")} href={href}>
          {label}
        </a>
      )}
    </>
  );
}

export function FirstQuestion({
  secondary = false,
  ...props
}: FirstQuestionProps & { secondary?: boolean }) {
  return (
    <LessonProgressSwitch
      continueLesson={
        <ContinueLesson href={withOrigin(props.playerPath, props.origin)} secondary={secondary} />
      }
      question={<QuestionScreen {...props} titled={!secondary} />}
    />
  );
}
