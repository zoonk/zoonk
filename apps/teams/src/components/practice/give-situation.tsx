"use client";

import { Give } from "@/components/give/give";
import { useExtracted } from "next-intl";

/** The company's one sheet for giving, with this conversation already picked. */
export function GiveSituation({
  company,
  situation: { id, title },
  today,
  ...button
}: {
  company: string;
  situation: { id: string; title: string };
  today: Date;
  size?: React.ComponentProps<typeof Give>["size"];
}) {
  const t = useExtracted();

  return (
    <Give
      {...button}
      company={company}
      from={{ what: { thing: { kind: "situation", situationId: id }, title } }}
      today={today}
    >
      {t({
        description: "[button] Picks who gets a conversation to practice.",
        message: "Give it to…",
      })}
    </Give>
  );
}
