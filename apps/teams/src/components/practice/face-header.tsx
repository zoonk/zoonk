import { PracticeFace } from "@/components/look/practice-face";
import { type PracticePerson } from "@zoonk/core/practice/practice-person";
import { STAGE_COLOR } from "./practice-stage";

/** Smaller on a short screen, where what's under it needs the room more. */
export const HEADER_FACE = "clamp(3.5rem, 11dvh, 5.75rem)";

/** Under a task's bar, whoever the page is about: `TaskFrame`'s `under`. */
export function underBar(children: React.ReactNode) {
  return {
    children: (
      <div className="-mt-9 flex flex-col items-center gap-2 pb-4 text-center">{children}</div>
    ),
    style: { backgroundColor: STAGE_COLOR },
  };
}

export function underBarOf(person: PracticePerson, title: string) {
  return underBar(
    <>
      <PracticeFace person={person} size={HEADER_FACE} />
      <h1 className="text-lg font-semibold tracking-tight">{title}</h1>
    </>,
  );
}
