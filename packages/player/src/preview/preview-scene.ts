import { type PlayableActivityStep } from "@zoonk/core/lesson-player/playable-lesson";
import { sceneLabels, sceneView } from "@zoonk/core/library/activities/templates/scene";

/** A scene as the lesson loader sends it, keeping the variants that the preview grades from. */
export function drawnScene(
  content: PlayableActivityStep["content"],
): PlayableActivityStep["content"] {
  if (content.template !== "scene" || content.fields.labels) {
    return content;
  }

  const view = sceneView(content.fields, sceneLabels("pt"));

  const rounds = view.rounds.map((round, index) => ({
    ...round,
    variants: content.fields.rounds[index]?.variants ?? [],
  }));

  return { ...content, fields: { ...view, rounds } };
}
