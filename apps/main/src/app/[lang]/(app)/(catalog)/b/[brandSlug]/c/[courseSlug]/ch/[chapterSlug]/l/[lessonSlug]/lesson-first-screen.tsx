import { type FirstChoiceScreen, FirstQuestion } from "@/components/catalog/first-question";
import { NoSessionNote } from "@/components/public/no-account-note";
import { StartBlock, StartLink } from "@/components/public/public-start";
import { StartLessonButton } from "@/components/public/start-lesson-button";
import { withOrigin } from "@/lib/public/public-hrefs";
import { type PublicLibraryLesson } from "@zoonk/core/library/lessons/get-public-library-lesson";
import { LESSON_BODY_CLASS, RichTextBlocks } from "@zoonk/learn/rich-text/rich-text-blocks";
import { cn } from "@zoonk/ui/lib/utils";
import { getExtracted } from "next-intl/server";
import { type ReactNode } from "react";

function FirstScreenSection({ children }: { children: ReactNode }) {
  return <section className="mt-8 sm:mt-10">{children}</section>;
}

function ChoiceScreen({
  lessonId,
  origin,
  playerPath,
  screen,
}: {
  lessonId: string;
  origin: string;
  playerPath: string;
  screen: FirstChoiceScreen;
}) {
  return (
    <FirstScreenSection>
      <FirstQuestion lessonId={lessonId} origin={origin} playerPath={playerPath} screen={screen} />
    </FirstScreenSection>
  );
}

export async function LessonFirstScreen({
  lessonId,
  origin,
  playerPath,
  screen,
}: {
  lessonId: string;
  origin: string;
  playerPath: string;
  screen: PublicLibraryLesson["firstScreen"];
}) {
  const t = await getExtracted();
  const startHref = withOrigin(playerPath, origin);
  const note = <NoSessionNote>{t("No account needed.")}</NoSessionNote>;

  if (screen?.kind === "choice") {
    return (
      <ChoiceScreen lessonId={lessonId} origin={origin} playerPath={playerPath} screen={screen} />
    );
  }

  if (screen?.kind === "text") {
    return (
      <FirstScreenSection>
        <RichTextBlocks className={cn(LESSON_BODY_CLASS, "mb-6")} text={screen.text} />

        <StartBlock className="mt-0 sm:mt-0" note={note}>
          <StartLink href={startHref}>{t("Start the lesson")}</StartLink>
        </StartBlock>
      </FirstScreenSection>
    );
  }

  if (screen) {
    return (
      <StartBlock note={note}>
        <StartLink href={startHref}>{t("Start the lesson")}</StartLink>
      </StartBlock>
    );
  }

  return (
    <StartBlock note={note}>
      <StartLessonButton lessonId={lessonId} origin={origin}>
        {t("Start this lesson")}
      </StartLessonButton>
    </StartBlock>
  );
}
