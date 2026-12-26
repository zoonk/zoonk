import { type SchoolChanges } from "../places/place-schema";
import { VELDORA } from "./invented-country";

const { ai: _ai, code: _code, parent: _parent, words: _words, ...rules } = VELDORA;

/** The same country as one school's own rules, for a school in a place nobody prepared. */
export const VELDORA_RULES: SchoolChanges = rules;
