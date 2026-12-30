import { type PageMissionStepKey } from "@zoonk/core/people/mission/contract";

export type PageMissionLinks = {
  hrefOf: (step: PageMissionStepKey) => string;
  /** False when it wasn't saved. */
  skip: () => Promise<boolean>;
};
