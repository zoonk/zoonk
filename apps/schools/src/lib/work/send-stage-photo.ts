import { type SchoolAnswer } from "@zoonk/core/schools/access/school-answer";
import { type ShownWorkFile } from "@zoonk/core/schools/work/hand-in-task";
import { postToApp } from "@zoonk/learner-web/lib/http/post-to-app";
import { fitFile } from "../fit-file";

type Stored =
  | SchoolAnswer<{ files: ShownWorkFile[]; workId: string }>
  | { status: "tooBig" | "unreadable" };

/**
 * The page a child wrote on. Null when it wasn't kept, so their teacher takes it again, and `held` when the one
 * that's there has to stay.
 */
export async function sendStagePhoto({
  classSubjectId,
  enrollmentId,
  file,
}: {
  classSubjectId: string;
  enrollmentId: string;
  file: File;
}): Promise<{ name: string; workId: string } | "held" | null> {
  const fitted = await fitFile(file);

  if (!fitted) {
    return null;
  }

  const body = new FormData();
  body.set("enrollment", enrollmentId);
  body.set("file", fitted);
  body.set("subject", classSubjectId);

  const sent = await postToApp<Stored>({ body, path: "/api/work-files/stage" });

  if (sent?.status === "refused" && sent.reason === "held") {
    return "held";
  }

  const [photo] = sent?.status === "ready" ? sent.data.files : [];
  return sent?.status === "ready" && photo ? { name: photo.name, workId: sent.data.workId } : null;
}
