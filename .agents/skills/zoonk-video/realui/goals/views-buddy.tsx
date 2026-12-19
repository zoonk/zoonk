import { type Lang } from "../story";
import { Checkpoint } from "./buddy-checkpoint";
import { BuddyTab } from "./buddy-energy";
import { BuddyGrew } from "./buddy-grew";
import { EnergyStatsPage, LevelPage } from "./buddy-stats";

export type View = (p: { lang: Lang; state: string; q: URLSearchParams }) => React.ReactNode;

export const views: Record<string, View> = {
  // The Energy chip now opens the stats page instead of a sheet.
  energy: ({ lang, q }) =>
    q.get("sheet") === "1" ? <EnergyStatsPage lang={lang} q={q} /> : <BuddyTab lang={lang} q={q} />,
  "energy-page": ({ lang, q }) => <EnergyStatsPage lang={lang} q={q} />,
  level: ({ lang, q }) => <LevelPage lang={lang} q={q} />,
  "buddy-grew": ({ lang, q }) => <BuddyGrew lang={lang} q={q} />,
  checkpoint: ({ lang, q }) => <Checkpoint lang={lang} q={q} state={q.get("state") ?? "intro"} />,
};
