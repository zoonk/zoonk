"use client";

import {
  type Compare,
  type PictureArea,
  type ProductPlace,
} from "@zoonk/core/library/steps/contract/product-screen-schemas";
import { useExtracted } from "next-intl";
import { BOOKING_RINGS, useBookingScreens } from "./booking-screens";
import { type ProductPictureFile, photo } from "./product-drawing";
import { ROBOT_BUTTON_RING, useRobotScreens } from "./robot-screens";

type Shown = { alt: string; frame?: PictureArea; picture: ProductPictureFile };

export type LessonScreen =
  | (Shown & { action?: string; kind: "picture"; ring?: PictureArea; text: string })
  | { compare: Compare; kind: "compare"; text: string }
  | { kind: "place"; place: ProductPlace; text: string }
  | (Shown & {
      /** The first is right. */
      kind: "guess";
      options: readonly string[];
      question: string;
      reveal: string;
    });

export type CompanyLessonStory = { screens: LessonScreen[]; title: string };

export function useRemindersLesson(): CompanyLessonStory {
  const t = useExtracted("brandDemo");
  const screens = useBookingScreens();
  const title = t("Remind everyone the day before");

  return {
    screens: [
      {
        alt: title,
        kind: "picture",
        picture: screens.day,
        text: t("What you’ll have: everyone **answers** the day before."),
      },
      {
        alt: title,
        kind: "picture",
        picture: screens.settings,
        ring: BOOKING_RINGS.remindersRow,
        text: t("Open Settings, then **Reminders**."),
      },
      {
        alt: title,
        kind: "picture",
        picture: screens.remindersOff,
        ring: BOOKING_RINGS.firstSwitch,
        text: t("Turn on **The day before**."),
      },
      {
        alt: title,
        kind: "picture",
        picture: screens.remindersOn,
        text: t("This is the text they get. They answer from their phone."),
      },
      {
        action: t({
          description: "The button at the end of a made-up booking app's lesson, into the app.",
          message: "Turn on my reminders",
        }),
        alt: title,
        kind: "picture",
        picture: screens.hours,
        text: t("Can’t make it? They pick another time themselves."),
      },
    ],
    title,
  };
}

/** From a help page without a picture, so each step is drawn from its names. */
export function useDepositLesson(): CompanyLessonStory {
  const t = useExtracted("brandDemo");

  const payments = t({
    description: "A page of a made-up booking app's settings.",
    message: "Payments",
  });

  const deposit = t({
    description: "A setting of a made-up booking app: part of the price is paid while booking.",
    message: "Take a deposit",
  });

  const place = { label: deposit, path: [t("Settings"), payments] };

  return {
    screens: [
      {
        kind: "place",
        place: { ...place, kind: "see" },
        text: t("What you’ll have: people who book and **show up**."),
      },
      {
        kind: "place",
        place: { ...place, kind: "turnOn" },
        text: t({
          description:
            "A step of a made-up booking app's lesson. The name in bold is the setting “Take a deposit”.",
          message: "Turn on **Take a deposit**. People who pay a little show up.",
        }),
      },
      {
        kind: "place",
        place: { kind: "choose", label: "20%", path: [...place.path, deposit] },
        text: t("Start with **20%**. You can change it for one person."),
      },
      {
        kind: "place",
        place: { ...place, kind: "press" },
        text: t("Send your link again. New bookings ask for it."),
      },
    ],
    title: t("Ask for a deposit"),
  };
}

export function useSourCupLesson(): CompanyLessonStory {
  const t = useExtracted("brandDemo");
  const title = t("Why today’s cup tastes sour");
  const cup = photo("sour-coffee");

  return {
    screens: [
      {
        alt: title,
        kind: "guess",
        options: [
          t({
            description: "Answers “Your coffee tastes sour. What went wrong?”",
            message: "The water wasn’t hot enough",
          }),
          t({
            description: "Answers “Your coffee tastes sour. What went wrong?”",
            message: "The beans are too fresh",
          }),
          t({
            description: "Answers “Your coffee tastes sour. What went wrong?”",
            message: "It needs sugar",
          }),
        ],
        picture: cup,
        question: t("Your coffee tastes sour. What went wrong?"),
        reveal: t(
          "Cooler water takes the sour part out of the beans and leaves the sweet part in.",
        ),
      },
      {
        alt: title,
        kind: "picture",
        picture: photo("coffee-bag"),
        text: t("Hotter water fixes most cups. The rest is in the **beans**."),
      },
      {
        compare: {
          others: [
            {
              goodFor: t({
                description: "What coffee pods do well, in a coffee roaster's comparison.",
                message: "Ready in a minute",
              }),
              name: t({
                description: "Single-serve coffee capsules, in a coffee roaster's comparison.",
                message: "Pods",
              }),
              stopsAt: t({
                description: "Where coffee pods stop, in a coffee roaster's comparison.",
                message: "Ground months ago",
              }),
            },
            {
              goodFor: t({
                description: "What a café does well, in a coffee roaster's comparison.",
                message: "Somebody makes it for you",
              }),
              name: t({
                description: "Buying coffee out, in a coffee roaster's comparison.",
                message: "A café",
              }),
              stopsAt: t({
                description: "Where a café stops, in a coffee roaster's comparison.",
                message: "You pay for every cup",
              }),
            },
          ],
          ours: {
            goodFor: t({
              description: "What a coffee roaster's own beans do well, in its comparison.",
              message: "Roasted this week",
            }),
            name: t("Your roastery"),
            stopsAt: t({
              description: "Where a coffee roaster's own beans stop, in its comparison.",
              message: "You grind and brew it yourself",
            }),
          },
        },
        kind: "compare",
        text: t("Three ways to a good cup"),
      },
      {
        action: t({
          description: "The button at the end of a made-up coffee roaster's lesson, into its shop.",
          message: "See this week’s beans",
        }),
        alt: title,
        kind: "picture",
        picture: photo("coffee-bag"),
        text: t("Try it with tomorrow’s first cup."),
      },
    ],
    title,
  };
}

const GLASS = { height: 0.82, width: 0.42, x: 0.36, y: 0.1 };
const ICE = { height: 0.3, width: 0.3, x: 0.41, y: 0.12 };
const BAG = { height: 0.7, width: 0.3, x: 0.345, y: 0.16 };

export function useIcedCoffeeLesson(): CompanyLessonStory {
  const t = useExtracted("brandDemo");
  const title = t("Iced coffee that isn’t watery");
  const glass = photo("iced-coffee");
  const shown = { alt: title, kind: "picture" as const };

  return {
    screens: [
      { ...shown, picture: glass, text: t("What you’ll have: cold coffee that stays **strong**.") },
      {
        ...shown,
        frame: ICE,
        picture: glass,
        text: t("Use cubes of **frozen coffee**. They melt into more coffee."),
      },
      {
        ...shown,
        picture: photo("coffee-bag"),
        ring: BAG,
        text: t("Take twice the **beans** you use for a hot cup."),
      },
      { ...shown, frame: GLASS, picture: glass, text: t("Add milk last.") },
    ],
    title,
  };
}

const CLIP = { height: 0.27, width: 0.1, x: 0.465, y: 0.14 };

export function useFreshBagLesson(): CompanyLessonStory {
  const t = useExtracted("brandDemo");
  const title = t("Make a bag taste good to the end");
  const bag = photo("coffee-bag");

  return {
    screens: [
      {
        alt: title,
        kind: "picture",
        picture: photo("iced-coffee"),
        text: t("What you’ll have: a last cup as good as the first."),
      },
      {
        alt: title,
        kind: "picture",
        picture: bag,
        ring: CLIP,
        text: t("Fold the top down twice, then **clip it** shut."),
      },
      {
        alt: title,
        kind: "picture",
        picture: bag,
        text: t("Keep it in a cupboard, away from the oven."),
      },
      {
        action: t({
          description: "The button at the end of a made-up coffee roaster's lesson, into its shop.",
          message: "See this week’s beans",
        }),
        alt: title,
        kind: "picture",
        picture: bag,
        text: t("Your turn."),
      },
    ],
    title,
  };
}

export function useNewSpotLesson(): CompanyLessonStory {
  const t = useExtracted("brandDemo");
  const screens = useRobotScreens();
  const title = t("Teach the arm a new spot");
  const arm = photo("robot-reach");

  return {
    screens: [
      {
        alt: title,
        kind: "picture",
        picture: arm,
        text: t("What you’ll have: the arm goes to the **new box** by itself."),
      },
      {
        alt: title,
        kind: "picture",
        picture: screens.save,
        ring: ROBOT_BUTTON_RING,
        text: t("Move the arm there by hand. Then press **Save this spot**."),
      },
      {
        alt: title,
        kind: "picture",
        picture: screens.play,
        ring: ROBOT_BUTTON_RING,
        text: t("Press **Run**. It goes to all three."),
      },
      {
        action: t({
          description: "The button at the end of a made-up robot maker's lesson, to its shop.",
          message: "See the arm",
        }),
        alt: title,
        kind: "picture",
        picture: arm,
        text: t("Your turn."),
      },
    ],
    title,
  };
}
