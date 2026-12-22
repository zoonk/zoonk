import {
  BikeIcon,
  BotIcon,
  Building2Icon,
  CalendarIcon,
  CoffeeIcon,
  type LucideIcon,
} from "lucide-react";

/** The made-up companies on this site: no real one appears before it agrees to. */
export const STAND_INS = {
  bikes: { color: "#0f766e", icon: BikeIcon },
  booking: { color: "#5b3fd1", icon: CalendarIcon },
  company: { color: "#1a45f6", icon: Building2Icon },
  roastery: { color: "#8a4a20", icon: CoffeeIcon },
  robots: { color: "#111318", icon: BotIcon },
} as const satisfies Record<string, { color: string; icon: LucideIcon }>;

export type StandIn = keyof typeof STAND_INS;
