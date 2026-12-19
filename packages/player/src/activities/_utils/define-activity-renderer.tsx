import { type ActivityReadings } from "@zoonk/core/library/activities/activity-readings";
import {
  type ActivityContentFor,
  type ActivityStepContent,
  type ActivityTemplateId,
} from "@zoonk/core/library/activities/activity-templates";
import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { type ComponentType } from "react";
import { type ActivityBadgeKind } from "../_components/activity-badge";
import {
  type ActivityCheckedProps,
  type ActivityRenderer,
  type ActivityStepProps,
  type AnyActivityCheckedProps,
  type AnyActivityRendererProps,
} from "../activity-renderer";

type Answer = ActivityStepProps["answer"];

type ResultPresentation = {
  title: (id: string) => React.ReactNode;
  feedback?: (explanation: React.ReactNode) => React.ReactNode;
};

export type ActivityPractice<TId extends ActivityTemplateId> = {
  distance?: (content: ActivityContentFor<TId>, answer: Answer) => number | undefined;
  result?: (
    content: ActivityContentFor<TId>,
    readings?: ActivityReadings,
  ) => ResultPresentation | undefined;
};

export type ActivityRendererEntry<TId extends ActivityTemplateId> = {
  answersOnCanvas: boolean;
  sandbox: boolean;
  restoreOnServer: boolean;
  usePractice: (content: ActivityStepContent) => {
    distance: (answer: Answer) => number | undefined;
    result: (readings?: ActivityReadings) => ResultPresentation | undefined;
  };
  loadPractice: () => void;
  numericQuestionAsTitle: (content: ActivityStepContent) => boolean;
  canvasAnswer: (
    content: ActivityStepContent,
    answer: Answer,
    shownAnswer: Answer,
  ) => Answer | undefined;
  badge: (content: ActivityStepContent) => ActivityBadgeKind | null;
  Canvas: (props: AnyActivityRendererProps) => React.ReactNode;
  Explain: (props: AnyActivityCheckedProps) => React.ReactNode;
  explains: (checked: AnyActivityCheckedProps) => boolean;
  load: () => Promise<unknown>;
  /** Brings Explain's piece ahead of its panel opening, so the panel opens with it drawn. */
  loadExplain: () => void;
  template: TId;
};

export type ActivityRendererMap<TId extends ActivityTemplateId> = {
  [Id in TId]: ActivityRendererEntry<Id>;
};

function isTemplate<TId extends ActivityTemplateId>(
  content: ActivityStepContent,
  template: TId,
): content is ActivityContentFor<TId> {
  return content.template === template;
}

/**
 * `badge` is the chip over the title, for an activity whose title can't say what it names: how the
 * screen is worked, or what comes first. A chip that only names the task repeats the title, which
 * says what to do, so most activities have none.
 *
 * `answersOnCanvas` is for a canvas whose own control is the whole numeric answer and shows it (a
 * guess on a scale): the step then draws no number field and its feedback repeats no numbers.
 *
 * `explain` is what a check has to say in words beyond the bar's one reason (each step's why, a
 * worked solution, what was mixed up), for Explain's panel `when` there is any. A canvas draws its
 * checked state and adds no sentence, so nothing on the screen moves at a check.
 */
export function defineActivityRenderer<TId extends ActivityTemplateId>({
  answersOnCanvas = false,
  sandbox = false,
  restoreOnServer = false,
  numericQuestionAsTitle,
  practice,
  canvasAnswer,
  badge,
  explain,
  load,
  template,
}: {
  answersOnCanvas?: boolean;
  sandbox?: boolean;
  restoreOnServer?: boolean;
  numericQuestionAsTitle?: (content: ActivityContentFor<TId>) => boolean;
  practice?: () => Promise<ActivityPractice<TId>>;
  canvasAnswer?: (
    content: ActivityContentFor<TId>,
    answer: Answer,
    shownAnswer: Answer,
  ) => Answer | undefined;
  badge?: ActivityBadgeKind | ((content: ActivityContentFor<TId>) => ActivityBadgeKind | null);
  explain?: {
    load: () => Promise<ComponentType<ActivityCheckedProps<TId>>>;
    when: (checked: ActivityCheckedProps<TId>) => boolean;
  };
  load: () => Promise<ActivityRenderer<TId>>;
  template: TId;
}): ActivityRendererEntry<TId> {
  // Not `lazy`: it suspends on its first render even when its code is already here, and React then
  // keeps the skeleton up for 300 ms.
  const renderer = createOnDemand(load);

  function Canvas({ content, ...props }: AnyActivityRendererProps) {
    const Renderer = renderer.useRequiredModule();

    if (!isTemplate(content, template)) {
      return null;
    }

    return <Renderer {...props} content={content} />;
  }

  const practicePiece = practice ? createOnDemand(practice) : null;

  function usePractice(content: ActivityStepContent) {
    const piece = practicePiece?.useRequiredModule();

    return {
      distance: (answer: Answer) =>
        isTemplate(content, template) ? piece?.distance?.(content, answer) : undefined,
      result: (readings?: ActivityReadings) =>
        isTemplate(content, template) ? piece?.result?.(content, readings) : undefined,
    };
  }

  const explainPiece = explain ? createOnDemand(explain.load) : null;

  function explains({ content, ...checked }: AnyActivityCheckedProps): boolean {
    return Boolean(
      explain && isTemplate(content, template) && explain.when({ ...checked, content }),
    );
  }

  function Explain({ content, ...checked }: AnyActivityCheckedProps) {
    const Piece = explainPiece?.useModule();

    if (!Piece || !isTemplate(content, template)) {
      return null;
    }

    return <Piece {...checked} content={content} />;
  }

  function badgeFor(content: ActivityStepContent): ActivityBadgeKind | null {
    if (typeof badge !== "function") {
      return badge ?? null;
    }

    return isTemplate(content, template) ? badge(content) : null;
  }

  return {
    Canvas,
    Explain,
    answersOnCanvas,
    badge: badgeFor,
    canvasAnswer: (content, answer, shownAnswer) =>
      isTemplate(content, template) ? canvasAnswer?.(content, answer, shownAnswer) : undefined,
    explains,
    load: renderer.load,
    loadExplain: () => void explainPiece?.load(),
    loadPractice: () => void practicePiece?.load(),
    numericQuestionAsTitle: (content) =>
      isTemplate(content, template) && numericQuestionAsTitle?.(content) === true,
    restoreOnServer,
    sandbox,
    template,
    usePractice,
  };
}
