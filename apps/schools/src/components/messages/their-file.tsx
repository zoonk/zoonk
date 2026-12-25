"use client";

import { getAnswerFilePath } from "@/lib/family-paths";
import { getWorkFileKind } from "@zoonk/core/schools/work/work-file-names";
import { cn } from "@zoonk/ui/lib/utils";
import { PaperclipIcon } from "lucide-react";
import { useFileName } from "../work/use-file-name";

type Sent = {
  deliveryId: string;
  /** False for whoever only hears that it came, such as the family that sent it. */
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
export function TheirFiles({
  mayOpen = true,
  papers,
  ...sent
}: Sent & { papers: readonly string[] }) {
  return (
    <span className={cn("flex", mayOpen ? "flex-col gap-5" : "flex-wrap gap-x-4 gap-y-1")}>
      {papers.map((name, index) => (
        <TheirFile key={name} mayOpen={mayOpen} name={name} number={index + 1} {...sent} />
      ))}
    </span>
  );
}
