import "server-only";
import { readUploadedBlob } from "../../library/sources/upload-blob";
import { runOwnCapability } from "../access/run-own-capability";
import { seeNotePhoto } from "./answer-notes";

/** The photo itself, for whoever sent it or was sent it. Null for anybody else. */
export async function readNotePhoto(asked: {
  company: string;
  noteId: string;
}): Promise<{ bytes: Uint8Array; contentType: string } | null> {
  const { company, noteId } = asked;
  const answer = await runOwnCapability({ capability: seeNotePhoto, company, sent: { noteId } });

  if (answer.status !== "ready") {
    return null;
  }

  const photo = await readUploadedBlob(seeNotePhoto.output.parse(answer.data).pathname);
  // Whatever arrived in its place, only a picture is ever sent back.
  return photo?.contentType.startsWith("image/") ? photo : null;
}
