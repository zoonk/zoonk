import { toFacePerson } from "@/components/look/to-face-person";
import { type ShownPerson } from "@zoonk/core/teams/people/person-look-contract";
import { PersonFace } from "@zoonk/learn/_components/person-face";

const FACE = 28;

/** What a colleague wrote back about one line of a practice, as a message from them. */
export function SaidBack({ by, words }: { by: ShownPerson; words: string }) {
  return (
    <div className="flex max-w-[80%] items-end gap-2 self-end">
      <p className="ring-border rounded-2xl px-4 py-2.5 wrap-break-word whitespace-pre-wrap ring-1 ring-inset">
        {words}
      </p>
      <PersonFace person={toFacePerson(by)} size={FACE} />
    </div>
  );
}
