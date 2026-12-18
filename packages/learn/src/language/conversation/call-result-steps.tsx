"use client";

import { buttonVariants } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { Steps } from "../../_components/steps";
import { type LearnBuddy } from "../../buddies/use-buddy-name";
import { LearnLink } from "../../learn-link";
import { ResultStory } from "../../session/story/result-story";
import { type StoryBeat } from "../../session/story/story-beats";
import { TaskMainLink } from "../../shell/task-frame";

export function CallResultLink({ children, href }: { children: React.ReactNode; href: string }) {
  return (
    <LearnLink className={buttonVariants({ size: "xl", variant: "outline" })} href={href}>
      {children}
    </LearnLink>
  );
}

export function CallResultSteps({
  ask,
  buddy,
  children,
  earned,
  exitHref,
  nextHref,
  nextTaskHref,
  steps,
}: {
  ask: React.ReactNode;
  buddy: LearnBuddy | null | undefined;
  children: React.ReactNode;
  earned: readonly StoryBeat[];
  exitHref: string;
  nextHref: string;
  nextTaskHref?: string | null;
  steps: { content: React.ReactNode; id: string; title?: string | null }[];
}) {
  const t = useExtracted();

  const items = steps.map((step, index) => ({
    content: step.content,
    id: step.id,
    nextLabel: steps[index + 1]?.title ?? undefined,
  }));

  const wayOn = nextTaskHref ? (
    <TaskMainLink href={nextTaskHref}>{t("Next task")}</TaskMainLink>
  ) : (
    <TaskMainLink href={nextHref}>{t("Continue")}</TaskMainLink>
  );

  return (
    <ResultStory buddy={buddy} earned={earned} exitHref={exitHref} wayOn={wayOn}>
      {(page) => (
        <Steps
          after={page.after}
          ask={ask}
          exitHref={exitHref}
          finalAction={page.next ?? wayOn}
          finalSecondAction={children}
          items={items}
          kept={page.kept}
          startAtEnd={page.startAtEnd}
        />
      )}
    </ResultStory>
  );
}
