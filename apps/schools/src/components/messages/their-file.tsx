"use client";

import { getAnswerFilePath } from "@/lib/school-paths";
import { getWorkFileKind } from "@zoonk/core/schools/work/work-file-names";
import { PaperclipIcon } from "lucide-react";
import { useFileName } from "../work/use-file-name";

type Sent = {
  deliveryId: string;
  /** False for whoever only hears that it came. */
  mayOpen?: boolean;
};

/** A photo or a paper a family sent back. */
export function TheirFile({
  deliveryId,
  mayOpen = true,
  name,
  number = 1,
}: Sent & { name: string; number?: number }) {
  const nameFile = useFileName();

  const shown = (
    <>
      <PaperclipIcon aria-hidden="true" className="size-4" />
      {nameFile(getWorkFileKind(name), number)}
    </>
  );

  return mayOpen ? (
    <a
      className="hit-area relative flex w-fit items-center gap-2"
      href={getAnswerFilePath(deliveryId, name)}
      rel="noreferrer"
      target="_blank"
    >
      {shown}
    </a>
  ) : (
    <span className="flex items-center gap-2">{shown}</span>
  );
}

/** Every page of what they sent, in the order it came. */
export function TheirFiles({ papers, ...sent }: Sent & { papers: readonly string[] }) {
  return (
    <span className="flex flex-col gap-5">
      {papers.map((name, index) => (
        <TheirFile key={name} name={name} number={index + 1} {...sent} />
      ))}
    </span>
  );
}
