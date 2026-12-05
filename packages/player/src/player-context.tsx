"use client";

import { type MouseEvent, type ReactNode, type Ref, createContext, useContext } from "react";

type PlayerLinkComponentProps = {
  "aria-busy"?: boolean;
  "aria-keyshortcuts"?: string;
  children: ReactNode;
  className?: string;
  href: string;
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void;
  prefetch?: boolean | "auto";
  ref?: Ref<HTMLAnchorElement>;
};

export type PlayerLinkComponent = (props: PlayerLinkComponentProps) => ReactNode;

type PlayerInteractionState = "active" | "paused";

const PlayerInteractionContext = createContext<PlayerInteractionState>("active");

export function usePlayerInteractionState(): PlayerInteractionState {
  return useContext(PlayerInteractionContext);
}

export { PlayerInteractionContext };

/**
 * What a step's answer controls take from the screen that draws them: `arrives` while the verdict
 * shown is the one a press just earned, so its marks draw in once, and `onPick` to answer a pick
 * with the screen's sound and tap.
 */
type PlayerAnswerFeel = { arrives: boolean; onPick: () => void };

const QUIET_FEEL: PlayerAnswerFeel = { arrives: false, onPick: () => null };

export const PlayerAnswerFeelContext = createContext<PlayerAnswerFeel>(QUIET_FEEL);

export function usePlayerAnswerFeel(): PlayerAnswerFeel {
  return useContext(PlayerAnswerFeelContext);
}
