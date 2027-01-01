"use client";

import { type LessonVisitInput } from "@zoonk/core/brands/lessons/contract";
import { getBrowserApiUrl } from "../lib/browser-api-url";
import { getWorkflowAuthHeaders } from "../lib/workflow/auth-headers";

const PAUSE_MS = 4000;

type Moment = Omit<LessonVisitInput, "embedded" | "reached">;

/**
 * Tells a company how far one visit to its lesson got. Nothing goes out before the first press, each
 * thing goes out once, and nothing on screen ever waits for it or hears that it failed. `embedded`
 * plays inside another page, so nothing about who it is goes along.
 */
export function createLessonVisit({
  brandSlug,
  embedded = false,
  lessonId,
}: {
  brandSlug: string;
  embedded?: boolean;
  lessonId: string;
}) {
  const url = `${getBrowserApiUrl()}/v1/brands/${encodeURIComponent(brandSlug)}/lessons/${lessonId}/visits`;
  const seen = new Set<string>();
  const said = new Set<string>();
  let person: Promise<Record<string, string>> | null = null;
  let waiting: string[] = [];
  let isOpened = false;
  let pause: ReturnType<typeof setTimeout> | undefined;

  function send(moment: Moment = {}) {
    clearTimeout(pause);

    if (waiting.length === 0 && Object.keys(moment).length === 0) {
      return;
    }

    const body = {
      ...(embedded && { embedded }),
      ...moment,
      ...(waiting.length > 0 && { reached: waiting }),
    };

    waiting = [];

    void Promise.resolve(person)
      .then((headers) =>
        fetch(url, {
          body: JSON.stringify(body satisfies LessonVisitInput),
          credentials: embedded ? "omit" : "same-origin",
          headers: { ...headers, "Content-Type": "application/json" },
          // It goes out even as the page closes.
          keepalive: true,
          method: "POST",
        }),
      )
      // A count that didn't get through is never worth a word to whoever is learning.
      .catch(() => null);
  }

  function say(name: keyof Moment) {
    if (!said.has(name)) {
      said.add(name);
      send({ [name]: true });
    }
  }

  return {
    finish: () => say("finished"),
    goOn: () => say("wentOn"),
    /**
     * Someone with an account may have agreed that the company sees what they finish, and the
     * company's own team never counts. What's said from here on waits to know them, and names nobody
     * when it can't.
     */
    knowPerson: () => {
      person ??= getWorkflowAuthHeaders().then(
        (headers) => ({ ...headers }),
        () => ({}),
      );
    },
    leave: () => {
      if (isOpened) {
        send();
      }
    },
    open: () => {
      isOpened = true;
      say("opened");
    },
    reach: (stepId: string) => {
      if (seen.has(stepId)) {
        return;
      }

      seen.add(stepId);
      waiting = [...waiting, stepId];

      if (isOpened) {
        clearTimeout(pause);
        pause = setTimeout(send, PAUSE_MS);
      }
    },
  };
}

export type LessonVisit = ReturnType<typeof createLessonVisit>;
