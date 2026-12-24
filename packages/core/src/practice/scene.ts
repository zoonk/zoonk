import { type PracticePage, type PracticeScene } from "@zoonk/ai/tasks/practice/practice-page";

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
