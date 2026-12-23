import { type SeenField } from "../../changes/_utils/submit-changes";

type Change = { model: string } & Record<string, unknown>;

/** What goes live, and what the person saw in it, which is checked again as it's written. */
export type Part = { fixes: { changes: Change[] }[]; kept: string[]; seen: SeenField[] };

export const NOTHING: Part = { fixes: [], kept: [], seen: [] };
