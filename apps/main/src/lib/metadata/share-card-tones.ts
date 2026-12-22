import { type Tone } from "@/components/marketing/poster-field";

export type ShareCardTone = Exclude<Tone, "paper">;

type ShareCardColors = { accent: string; field: string; ink: string; muted: string; solid: string };

const ON_DEEP = { accent: "#acfff0", ink: "#ffffff", muted: "#e8ecff" };
const ON_LIGHT = { accent: "#144af2", ink: "#0e1632", muted: "#38415f" };

/** The posters' light color fields (`@zoonk/ui/styles/posters.css`), which Satori can't read from CSS. */
export const SHARE_CARD_TONES: Readonly<Record<ShareCardTone, ShareCardColors>> = {
  blue: {
    ...ON_DEEP,
    field: "linear-gradient(145deg, #133bf1, #2156ff 50%, #3573f3)",
    solid: "#1a45f6",
  },
  mint: {
    accent: "#00635a",
    field: "linear-gradient(147deg, #e5fff8, #a3eee4 70%, #8de2db)",
    ink: ON_LIGHT.ink,
    muted: "#1d4a4c",
    solid: "#defdf6",
  },
  peach: {
    accent: "#9c3500",
    field: "linear-gradient(150deg, #fff6df, #ffc57d)",
    ink: ON_LIGHT.ink,
    muted: "#553a1c",
    solid: "#fff3da",
  },
  sky: {
    ...ON_LIGHT,
    field: "linear-gradient(148deg, #f6f9ff, #dceaff 47%, #bcd2ff)",
    solid: "#f3f7ff",
  },
  violet: {
    ...ON_DEEP,
    field: "linear-gradient(148deg, #4221ad, #6242dc 55%, #7f62f0)",
    solid: "#4a29b8",
  },
};
