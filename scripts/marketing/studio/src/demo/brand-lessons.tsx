"use client";

import { CompanyLessonPlayer } from "./company-lesson-player";
import {
  useFreshBagLesson,
  useNewSpotLesson,
  useRemindersLesson,
  useSourCupLesson,
} from "./company-lessons";

/** Where each scene opens its lesson, from its first screen. */
const PLACES = { compare: 2, guess: 0, ring: 1, switch: 2 };

export function RemindersLesson() {
  return <CompanyLessonPlayer at={PLACES.switch} story={useRemindersLesson()} />;
}

export function FreshBagLesson() {
  return <CompanyLessonPlayer at={PLACES.ring} story={useFreshBagLesson()} />;
}

export function SourCupLesson() {
  return <CompanyLessonPlayer at={PLACES.guess} story={useSourCupLesson()} />;
}

export function WaysToCoffeeLesson() {
  return <CompanyLessonPlayer at={PLACES.compare} story={useSourCupLesson()} />;
}

export function NewSpotLesson() {
  return <CompanyLessonPlayer at={0} story={useNewSpotLesson()} />;
}

export function SaveSpotLesson() {
  return <CompanyLessonPlayer at={PLACES.ring} story={useNewSpotLesson()} />;
}
