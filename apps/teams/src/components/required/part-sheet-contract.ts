import { type saveLawPart } from "@zoonk/core/teams/required/save-law-part";
import { type z } from "zod";
import { type Part } from "./part-words";

export const MAX_NAME = 120;

export type Said = Omit<z.input<typeof saveLawPart.input>, "trainingId">;

export type PartSheetProps = {
  busy: boolean;
  /** Null while it can't be left for another day. */
  later: React.ReactNode;
  description?: string;
  /** An official one to start from. */
  example: React.ReactNode;
  label: string;
  onClose: () => void;
  onSave: (said: Said) => void;
  part: Part;
};
