export type LineKind =
  | "absent"
  | "ask"
  | "families"
  | "goneHelper"
  | "guessedAt"
  | "joinAsk"
  | "late"
  | "lockedOut"
  | "missing"
  | "notTaken"
  | "plansToRead"
  | "talk";

/**
 * What comes first, by a fixed rule and never by a guess: a child nobody can find, one who asked for somebody,
 * then what's unsafe, then what stops a class or a child today, then the rest. A new kind of line takes its
 * place here.
 */
export const WAITING_ORDER = {
  coordinator: [
    "missing",
    "ask",
    "absent",
    "talk",
    "notTaken",
    "guessedAt",
    "lockedOut",
    "late",
    "plansToRead",
    "families",
    "joinAsk",
    "goneHelper",
  ],
  lead: [
    "missing",
    "ask",
    "absent",
    "guessedAt",
    "notTaken",
    "lockedOut",
    "late",
    "families",
    "talk",
    "plansToRead",
    "joinAsk",
    "goneHelper",
  ],
  office: [
    "missing",
    "ask",
    "absent",
    "lockedOut",
    "late",
    "families",
    "guessedAt",
    "notTaken",
    "talk",
    "plansToRead",
    "joinAsk",
    "goneHelper",
  ],
} as const satisfies Record<string, readonly LineKind[]>;
