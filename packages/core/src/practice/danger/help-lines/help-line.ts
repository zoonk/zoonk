import { type PracticeDanger } from "@zoonk/ai/tasks/practice/practice-marks";

export type HelpLine = {
  /** As it's dialed there. Null when help starts on its page. */
  call: string | null;
  name: string;
  /** The page the number was read on, by the service or its government. */
  url: string;
};

export type CountryHelp = {
  ambulance: string;
  /** Empty when we found no official page to read it on. */
  lines: Record<PracticeDanger, readonly HelpLine[]>;
  police: string;
};
