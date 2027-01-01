"use client";

import { useChange } from "@/components/use-change";
import { useRequestId } from "@/components/use-request-id";
import { askForCourseAction } from "@/lib/actions/course-actions";
import { getCoursePath } from "@/lib/training-paths";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { sendFile } from "../send-files";
import { useCourseRefusals } from "../use-refusals";
import { carryFit } from "./carried-fit";

type Need = { documentIds?: readonly string[]; files?: readonly File[]; words: string };

/** Null when one couldn't be sent. */
async function sendAll(company: string, files: readonly File[]): Promise<string[] | null> {
  const sent = await Promise.all(files.map((file) => sendFile({ company, file })));
  const ids = sent.flatMap((answer) => (answer.status === "ready" ? answer.data.documentId : []));
  return ids.length === files.length ? ids : null;
}

/** Names what a team needs as a course and opens it. Nothing is paid for before the press on that page. */
export function useAskForCourse(company: string) {
  const router = useRouter();
  const refusals = useCourseRefusals();
  const { change, pending, save } = useChange();
  const { toRequestId } = useRequestId();

  const act = async ({ documentIds = [], files = [], words }: Need) => {
    const added = await sendAll(company, files);

    return added
      ? askForCourseAction(company, {
          documentIds: [...documentIds, ...added],
          requestId: toRequestId([words, documentIds, files.map(({ name, size }) => [name, size])]),
          words,
        })
      : ({ status: "notFound" } as const);
  };

  const options = {
    onReady: ({
      sorted,
      trainingId,
    }: {
      sorted: Parameters<typeof carryFit>[0]["sorted"];
      trainingId: string;
    }) => {
      carryFit({ sorted, trainingId });
      router.push(getCoursePath({ company, trainingId }));
    },
    refusals,
  };

  return {
    /** From a button. */
    ask: (need: Need) => change(() => act(need), options),
    /** From a form, which waits for it. */
    askAndWait: (need: Need) => save(() => act(need), options),
    pending,
  };
}
