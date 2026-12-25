"use client";

import { addAddressAction, addFileAction, openUploadAction } from "@/lib/actions/document-actions";
import { type TeamsAnswer } from "@zoonk/core/teams/access/teams-answer";
import { sendToStorage } from "@zoonk/utils/send-to-storage";

type Added = TeamsAnswer<{ documentId: string }>;

const FAILED = { status: "notFound" } as const;

/** `replaces` is the document it takes the place of. */
export async function sendFile({
  company,
  file,
  replaces,
}: {
  company: string;
  file: File;
  replaces?: string;
}): Promise<Added> {
  const pathname = await sendToStorage({
    file,
    openPlace: (fileName) => openUploadAction(company, fileName),
  });

  return pathname ? addFileAction(company, { fileName: file.name, pathname, replaces }) : FAILED;
}

export function sendAddress({ company, url }: { company: string; url: string }): Promise<Added> {
  return addAddressAction(company, { url });
}
