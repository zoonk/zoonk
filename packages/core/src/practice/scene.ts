import { type PracticePage, type PracticeScene } from "@zoonk/ai/tasks/practice/practice-page";

/** The page with one of its secrets: another each time somebody practices it. */
export function pickScene({
  page: { secrets, ...page },
  timesBefore,
}: {
  page: PracticePage;
  timesBefore: number;
}): PracticeScene {
  const secret = secrets[timesBefore % secrets.length];

  if (!secret) {
    throw new Error(`The page "${page.title}" hides nothing`);
  }

  return { ...page, ...secret };
}
