import { LessonOpening } from "./_components/lesson-opening";
import { ScreenSaid } from "./_components/screen-said";
import { WatchVideo } from "./_components/watch-video";
import { CompanyAside } from "./company-aside";
import { type CompanyScreens } from "./lesson-player-context";
import { PageExplanation } from "./steps/page-explanation";

/** What a company's lesson draws its own way. Whoever plays one hands it over, so no other lesson loads it. */
export const COMPANY_SCREENS: CompanyScreens = {
  Aside: CompanyAside,
  Explanation: PageExplanation,
  Opening: LessonOpening,
  Said: ScreenSaid,
  Video: WatchVideo,
};
