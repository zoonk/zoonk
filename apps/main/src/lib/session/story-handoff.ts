"use client";

import { type CompletionStory } from "@zoonk/core/sessions/completion-story-contract";

/**
 * What skipping a set's last stop finished, carried to the session's screen in this tab only: it's
 * never saved, so a reload or a shared link goes straight to what's next.
 */
const stories = new Map<string, CompletionStory>();

export function handOverStory(story: CompletionStory): string {
  stories.set(story.completionId, story);
  return story.completionId;
}

export function readHandedStory(storyId: string | null): CompletionStory | null {
  return storyId ? (stories.get(storyId) ?? null) : null;
}

export function forgetHandedStory(storyId: string) {
  stories.delete(storyId);
}
