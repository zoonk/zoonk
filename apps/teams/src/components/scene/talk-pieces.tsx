import { type Placed } from "@zoonk/ui/components/poster";
import { type ComponentProps } from "react";
import { PracticeBubble, PracticeFace } from "../look/practice-face";
import { Lying } from "./lying";

/** What somebody says, over their face. */
export function BubblePiece({ children, ...placed }: Placed & { children: string }) {
  return (
    <Lying className="teams-bubble" {...placed}>
      <PracticeBubble>{children}</PracticeBubble>
    </Lying>
  );
}

/** What whoever practices answers, in their own color. */
export function AnswerPiece({ children, ...placed }: Placed & { children: string }) {
  return (
    <Lying className="teams-answer" {...placed}>
      <p>{children}</p>
    </Lying>
  );
}

/** Whom they talk to, with the face the talk left them. */
export function TalkFacePiece({
  look,
  mood,
  person,
  ...placed
}: Placed & Pick<ComponentProps<typeof PracticeFace>, "look" | "mood" | "person">) {
  return (
    <Lying className="teams-face" {...placed}>
      <PracticeFace look={look} mood={mood} person={person} size="100cqw" />
    </Lying>
  );
}
