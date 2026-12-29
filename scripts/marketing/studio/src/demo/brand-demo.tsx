import { type ComponentType } from "react";
import { DocsPage, NewCoursePage, PeoplePage, ProblemsPage } from "./brand-dashboard";
import { BikeUnderstood, BikesPage, BookingPage, RoasteryPage, RobotsPage } from "./brand-pages";
import { JobPlan } from "./brand-plan";
import { BrandProducts, BrandTeam, JobOpening } from "./brand-profile";
import { BrandShareCard } from "./brand-share-card";

/** The companies' pages the brands site pictures (`apps/brands/src/lib/pieces.ts`), and its share card. */
export const BRAND_SCREENS: Readonly<Record<string, ComponentType>> = {
  "brand-bikes": BikesPage,
  "brand-booking": BookingPage,
  "brand-docs": DocsPage,
  "brand-job": JobOpening,
  "brand-job-plan": JobPlan,
  "brand-new-course": NewCoursePage,
  "brand-people": PeoplePage,
  "brand-problems": ProblemsPage,
  "brand-products": BrandProducts,
  "brand-roastery": RoasteryPage,
  "brand-robots": RobotsPage,
  "brand-share-card": BrandShareCard,
  "brand-team": BrandTeam,
  "brand-understood": BikeUnderstood,
};
