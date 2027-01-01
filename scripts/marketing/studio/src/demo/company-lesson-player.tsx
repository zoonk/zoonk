"use client";

import { DemoLearnProvider } from "@/components/demo/demo-learn-provider";
import {
  type PlayableLibraryLesson,
  type PlayableLibraryStep,
} from "@zoonk/core/lesson-player/playable-lesson";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { WholeLesson } from "@zoonk/learner-web/company/whole-lesson";
import { LessonEmbedShell } from "@zoonk/player/lesson/embed/lesson-embed-shell";
import { LessonPlayerProvider } from "@zoonk/player/lesson/lesson-player-provider";
import { LessonPlayerShell } from "@zoonk/player/lesson/lesson-player-shell";
import { PREVIEW_LEARNER_ID, localAdapters } from "@zoonk/player/preview/preview-lesson";
import { PreviewLink } from "@zoonk/player/preview/preview-link";
import { contentStep } from "@zoonk/player/preview/preview-steps";
import { useIsMounted } from "@zoonk/ui/hooks/use-is-mounted";
import { type CompanyLessonStory, type LessonScreen } from "./company-lesson-story";
import { StandInLook } from "./stand-in-look";
import { type StandIn } from "./stand-ins";

const LESSON_ID = "00000000-0000-4000-8000-0000000000b0";

function toStepId(position: number) {
  return `00000000-0000-4000-9000-${String(position).padStart(12, "0")}`;
}

function toContent(screen: LessonScreen, id: string): PlayableLibraryStep {
  if (screen.kind === "compare") {
    return contentStep("explanation", {
      content: { compare: screen.compare, text: screen.text },
      id,
    });
  }

  if (screen.kind === "place") {
    return contentStep("explanation", { content: { place: screen.place, text: screen.text }, id });
  }

  if (screen.kind === "words") {
    return contentStep("explanation", { content: { text: screen.text }, id });
  }

  const { alt, picture } = screen;
  const image = { ...picture, alt, id: `${id}-picture` };
  const asked = { alt, prompt: alt };

  if (screen.kind === "guess") {
    const { options, question, reveal } = screen;

    return contentStep("hook", {
      content: {
        image: asked,
        options: options.map((text, index) => ({
          id: `option-${index}`,
          isCorrect: index === 0,
          text,
        })),
        question,
        reveal,
        variant: "guess",
      },
      id,
      image,
    });
  }

  const { action, frame, ring, text } = screen;

  return contentStep("explanation", {
    content: {
      ...(action && { action: { label: action, url: "https://example.com" } }),
      frame,
      image: asked,
      ring,
      text,
    },
    id,
    image,
  });
}

function toLesson({ screens, title }: CompanyLessonStory, language: string): PlayableLibraryLesson {
  return {
    canDo: null,
    chapter: null,
    description: "",
    id: LESSON_ID,
    language,
    level: "beginner",
    skills: [],
    steps: screens.map((screen, position) => ({
      ...toContent(screen, toStepId(position)),
      position,
    })),
    summary: null,
    targetLanguage: null,
    title,
  };
}

type Shown = {
  at: number;
  /** As it plays inside the company's own website. */
  isInside?: boolean;
  story: CompanyLessonStory;
};

function LessonAt({ at, isInside = false, story }: Shown) {
  const lesson = toLesson(story, useAppLocale());

  return (
    <LessonPlayerProvider
      adapters={localAdapters(lesson)}
      isPageLesson
      lesson={lesson}
      linkComponent={PreviewLink}
      place={{
        atMap: false,
        examples: [],
        guesses: story.screens
          .slice(0, at)
          .flatMap(({ kind }, index) =>
            kind === "guess" ? [{ optionId: "option-0", stepId: toStepId(index) }] : [],
          ),
        missing: [],
        samples: [],
        stepId: toStepId(at),
      }}
      routes={{
        exit: "#",
        exitTo: null,
        mistakes: "#",
        nextLesson: null,
        seePlan: () => "#",
        signUp: "#",
      }}
      slots={isInside ? undefined : { headerEnd: <WholeLesson lesson={lesson} /> }}
      viewer={{ learnerId: PREVIEW_LEARNER_ID }}
    >
      {isInside ? <LessonEmbedShell /> : <LessonPlayerShell />}
    </LessonPlayerProvider>
  );
}

export function CompanyLessonPlayer({ company, ...props }: Shown & { company: StandIn }) {
  const isMounted = useIsMounted();

  return (
    <DemoLearnProvider>
      <StandInLook company={company}>
        <div className="contents" data-slot="demo-content">
          {isMounted && <LessonAt {...props} />}
        </div>
      </StandInLook>
    </DemoLearnProvider>
  );
}
