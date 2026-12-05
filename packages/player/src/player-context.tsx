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
