import { draftComment, takeCommentsToDraft } from "@zoonk/core/schools/marks/draft-comment";

type Draft = Awaited<ReturnType<typeof takeCommentsToDraft>>[number];

export async function takeSchoolDraftsStep(): Promise<Draft[]> {
  "use step";

  return takeCommentsToDraft(new Date());
}

/** Ids alone go in, since a run's log keeps them. What's written stays in the school's own records. */
export async function writeSchoolDraftStep(draft: Draft): Promise<void> {
  "use step";

  await draftComment(draft);
}
