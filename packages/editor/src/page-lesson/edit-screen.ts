import {
  type DraftScreen,
  type LessonDraft,
  type ScreenOf,
} from "@zoonk/core/brands/lesson-drafts/draft-contract";

export type Edit = (write: (screen: DraftScreen) => DraftScreen) => void;

export function toEdit<Type extends DraftScreen["type"]>(edit: Edit, type: Type) {
  return (change: Partial<Omit<ScreenOf<Type>, "id" | "type">>) =>
    edit((screen) => (screen.type === type ? { ...screen, ...change } : screen));
}

export function findPlace({ screens }: LessonDraft, id: string): "first" | "last" | "middle" {
  const index = screens.findIndex((screen) => screen.id === id);

  if (index === 0) {
    return "first";
  }

  return index === screens.length - 1 ? "last" : "middle";
}
