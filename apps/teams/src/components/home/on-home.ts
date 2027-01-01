import { type Ground } from "@zoonk/learn/_components/ground";

/** What everything on Home is drawn with. */
export type OnHome = {
  company: string;
  /** The company's own color. */
  ground: Ground;
  today: Date;
};
