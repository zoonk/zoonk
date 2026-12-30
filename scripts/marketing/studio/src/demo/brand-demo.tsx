import { type ComponentType } from "react";
import { AskYourAI } from "./brand-ask-ai";
import { FilmPage, QuestionsPage } from "./brand-dashboard";
import {
  FreshBagLesson,
  NewSpotLesson,
  RemindersLesson,
  SaveSpotLesson,
  SourCupLesson,
  WaysToCoffeeLesson,
} from "./brand-lessons";
import { DraftScreenPage, MakerScreen, NumbersScreen, PublishedScreen } from "./brand-maker";
import { BikesPage, BookingPage, RoasteryPage, RobotsPage } from "./brand-pages";
import { JobPlan } from "./brand-plan";
import { BrandProducts, BrandTeam, JobOpening } from "./brand-profile";
import { BrandShareCard } from "./brand-share-card";

/** The companies' pages the brands site pictures (`apps/brands/src/lib/pieces.ts`), and its share card. */
export const BRAND_SCREENS: Readonly<Record<string, ComponentType>> = {
  "brand-ask-ai": AskYourAI,
  "brand-bikes": BikesPage,
  "brand-booking": BookingPage,
  "brand-draft": DraftScreenPage,
  "brand-film": FilmPage,
  "brand-fresh-bag": FreshBagLesson,
  "brand-job": JobOpening,
  "brand-job-plan": JobPlan,
  "brand-maker": MakerScreen,
  "brand-new-spot": NewSpotLesson,
  "brand-numbers": NumbersScreen,
  "brand-products": BrandProducts,
  "brand-published": PublishedScreen,
  "brand-questions": QuestionsPage,
  "brand-reminders": RemindersLesson,
  "brand-roastery": RoasteryPage,
  "brand-robots": RobotsPage,
  "brand-save-spot": SaveSpotLesson,
  "brand-share-card": BrandShareCard,
  "brand-sour-cup": SourCupLesson,
  "brand-team": BrandTeam,
  "brand-ways-to-coffee": WaysToCoffeeLesson,
};
