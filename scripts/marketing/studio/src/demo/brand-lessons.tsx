"use client";

import { CompanyLessonPlayer } from "./company-lesson-player";
import {
  useFreshBagLesson,
  useNewSpotLesson,
  useRemindersLesson,
  useSourCupLesson,
} from "./company-lessons";

const PLACES = { compare: 2, guess: 0, ring: 1, switch: 2 };

export function RemindersLesson() {
  return <CompanyLessonPlayer at={PLACES.switch} company="booking" story={useRemindersLesson()} />;
}

export function RemindersInside() {
  return (
    <CompanyLessonPlayer
      at={PLACES.switch}
      company="booking"
      isInside
      story={useRemindersLesson()}
    />
  );
}

export function FreshBagLesson() {
  return <CompanyLessonPlayer at={PLACES.ring} company="roastery" story={useFreshBagLesson()} />;
}

export function SourCupLesson() {
  return <CompanyLessonPlayer at={PLACES.guess} company="roastery" story={useSourCupLesson()} />;
}

export function SourCupInside() {
  return (
    <CompanyLessonPlayer at={PLACES.guess} company="roastery" isInside story={useSourCupLesson()} />
  );
}

export function WaysToCoffeeLesson() {
  return <CompanyLessonPlayer at={PLACES.compare} company="roastery" story={useSourCupLesson()} />;
}

export function NewSpotLesson() {
  return <CompanyLessonPlayer at={0} company="robots" story={useNewSpotLesson()} />;
}

export function SaveSpotLesson() {
  return <CompanyLessonPlayer at={PLACES.ring} company="robots" story={useNewSpotLesson()} />;
}
