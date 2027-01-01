import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { type CoverSubject } from "@zoonk/learn/_components/cover";
import { type Ground } from "@zoonk/learn/_components/ground";
import { type PictureState } from "@zoonk/learn/_components/picture-card";

/** One thing of somebody's queue, drawn large as the cover or small as a card. */
export type QueueItem = {
  /** The cover's buttons, the main one last. */
  actions: React.ReactNode;
  /** In the picture's place on its card, such as a face. */
  art?: React.ReactNode;
  ground?: Ground;
  /** Where its card leads. Left out, a press brings it to the cover, where it's done. */
  href?: string;
  key: string;
  /** One line under its name, on the cover alone. */
  line?: React.ReactNode;
  /** One small thing on its card: a day, or who wrote it. */
  mark?: React.ReactNode;
  picture?: LessonIcon | null;
  /** How far along they are, from 0 to 1. */
  share?: number;
  state?: PictureState;
  subject: CoverSubject;
  /** On the cover's corner, such as that it's a draft. */
  tag?: React.ReactNode;
  title: string;
};
