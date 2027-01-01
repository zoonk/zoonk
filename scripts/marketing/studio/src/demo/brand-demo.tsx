import { type ComponentType } from "react";
import { AskYourAI } from "./brand-ask-ai";
import { CourseNext, CoursePage } from "./brand-course";
import { FilmPage, QuestionsPage } from "./brand-dashboard";
import { CourseFromDocs, StepFromDocs } from "./brand-from-docs";
import {
  FreshBagLesson,
  NewSpotLesson,
  RemindersInside,
  RemindersLesson,
  SaveSpotLesson,
  SourCupInside,
  SourCupLesson,
  WaysToCoffeeLesson,
} from "./brand-lessons";
import { DraftScreenPage, MakerScreen, NumbersScreen, PublishedScreen } from "./brand-maker";
import { HelpPage, ShopPage } from "./brand-own-site";
import { BikesPage, BookingPage, RoasteryPage, RobotsPage } from "./brand-pages";
import { JobPlan } from "./brand-plan";
import { BrandProducts, BrandTeam, JobOpening } from "./brand-profile";
import { BrandShareCard } from "./brand-share-card";

/** The companies' pages the brands site pictures (`apps/brands/src/lib/pieces.ts`), and its share card. */
export const BRAND_SCREENS: Readonly<Record<string, ComponentType>> = {
  "brand-ask-ai": AskYourAI,
  "brand-bikes": BikesPage,
  "brand-booking": BookingPage,
  "brand-course": CoursePage,
  "brand-course-next": CourseNext,
  "brand-docs-course": CourseFromDocs,
  "brand-docs-step": StepFromDocs,
  "brand-draft": DraftScreenPage,
  "brand-film": FilmPage,
  "brand-fresh-bag": FreshBagLesson,
  "brand-help-page": HelpPage,
  "brand-job": JobOpening,
  "brand-job-plan": JobPlan,
  "brand-maker": MakerScreen,
  "brand-new-spot": NewSpotLesson,
  "brand-numbers": NumbersScreen,
  "brand-products": BrandProducts,
  "brand-published": PublishedScreen,
  "brand-questions": QuestionsPage,
  "brand-reminders": RemindersLesson,
  "brand-reminders-inside": RemindersInside,
  "brand-roastery": RoasteryPage,
  "brand-robots": RobotsPage,
  "brand-save-spot": SaveSpotLesson,
  "brand-share-card": BrandShareCard,
  "brand-shop-page": ShopPage,
  "brand-sour-cup": SourCupLesson,
  "brand-sour-cup-inside": SourCupInside,
  "brand-team": BrandTeam,
  "brand-ways-to-coffee": WaysToCoffeeLesson,
};
