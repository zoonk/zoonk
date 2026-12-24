import { type StoredChange } from "@zoonk/core/content-fixes/contract";

/** What only the content schools get changes by; an official item's short title reads as any field. */
export type SchoolChange = Extract<StoredChange, { op: "correct" | "setTeaches" }>;

export function isSchoolChange(change: StoredChange): change is SchoolChange {
  return change.op === "correct" || change.op === "setTeaches";
}

export function SchoolChangeWords({ change }: { change: SchoolChange }) {
  if (change.op === "correct") {
    return (
      <p className="text-sm">
        Changes “{change.swap.from}” to “{change.swap.to}” wherever the newest class says it, as a
        new version.
      </p>
    );
  }

  return (
    <p className="text-sm">
      {change.teaches
        ? "Says again that this lesson teaches the item."
        : "Schools stop getting this lesson for the item. It stays a lesson."}
    </p>
  );
}
