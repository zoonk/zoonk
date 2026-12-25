import { createContext, use } from "react";

/** The part of a canvas the last press got wrong, by its id, on a guide's turn about pressing one. */
export const WrongPartContext = createContext<string | null>(null);

export function useWrongPart(): string | null {
  return use(WrongPartContext);
}
