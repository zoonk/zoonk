"use client";

import { StateMark } from "@/components/state-mark";
import { showCode } from "@zoonk/core/schools/keys/key-code";
import { type InvitedLeader } from "@zoonk/core/schools/staff/invite-leaders";

const SENT = {
  emailed: { state: "approved", words: "Emailed" },
  failed: { state: "failed", words: "The email didn’t go" },
  toPrint: { state: "pending", words: "No email" },
} as const;

/** What went out, and each code for whoever has no email or reads theirs over the phone. */
export function InvitedList({ invited }: { invited: readonly InvitedLeader[] }) {
  return (
    <ul className="divide-y">
      {invited.map(({ code, name, school, sent }) => (
        <li className="flex items-center gap-4 py-3" key={school.id}>
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-sm font-medium">{name}</span>
            <span className="text-muted-foreground truncate text-xs">{school.name}</span>
          </div>
          <StateMark state={SENT[sent].state}>{SENT[sent].words}</StateMark>
          <span className="font-mono text-sm">{showCode(code)}</span>
        </li>
      ))}
    </ul>
  );
}
