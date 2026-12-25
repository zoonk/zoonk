import { createContext } from "react";

/** The decimals a practice's question reads at, for the turn that lets the learner play on after it. */
export const AskedPlacesContext = createContext<number | null>(null);
