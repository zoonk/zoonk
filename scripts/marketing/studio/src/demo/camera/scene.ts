"use client";

import { type CardsReading } from "@/camera/cards.worker";
import { createContext } from "react";

/** What a picture's camera looks at. The app draws everything over it. */
type Scene = {
  cards: CardsReading | null;
  /** The address of the drawing that stands for the video. */
  picture: string;
};

export const SceneContext = createContext<Scene>({ cards: null, picture: "" });
