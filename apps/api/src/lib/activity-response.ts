import { type StudyBlockCompletionView } from "@zoonk/core/sessions/completion-contract";
import { type CompletionStory } from "@zoonk/core/sessions/completion-story-contract";
import { retiredCompletionFields } from "./openapi/schemas/activity";

export function serializeStory(story: CompletionStory) {
  return {
    ...story,
    beats: story.beats.map((beat) => {
      if (beat.kind !== "missions") {
        return beat;
      }

      const { bonus: _bonus, ...missions } = beat;
      return missions;
    }),
  };
}

export function serializeActivityResult<
  T extends {
    missionMoment?: { fullMeal: unknown } | null;
    queue?: unknown;
    story?: CompletionStory;
  },
>(activity: T) {
  const { missionMoment, queue: _queue, story, ...details } = activity;
  const missions = missionMoment && (({ fullMeal: _fullMeal, ...rest }) => rest)(missionMoment);

  return {
    ...details,
    ...(missionMoment !== undefined && { missionMoment: missions }),
    ...(story && { story: serializeStory(story) }),
  };
}

export function serializeBlockCompletion(completion: StudyBlockCompletionView) {
  const { story, ...details } = completion;
  const retired = new Set(Object.keys(retiredCompletionFields));

  return {
    ...Object.fromEntries(Object.entries(details).filter(([key]) => !retired.has(key))),
    ...(story && { story: serializeStory(story) }),
  };
}
