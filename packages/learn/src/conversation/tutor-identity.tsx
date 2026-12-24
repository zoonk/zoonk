"use client";

import { Message, MessageContent } from "@zoonk/ui/components/message";
import { MessageCircleQuestionIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { BuddyArt } from "../buddies/buddy-art";
import { type LearnBuddy, resolveLearnBuddy, useBuddyName } from "../buddies/use-buddy-name";

export type { LearnBuddy } from "../buddies/use-buddy-name";

/**
 * `avatar` marks the buddy's words; `figure` is the whole buddy, for a place it has to itself;
 * `buddy` is who they draw, for a place that draws its own (a face that plays an act).
 */
export type TutorIdentity = {
  avatar: React.ReactNode;
  buddy: LearnBuddy | null;
  figure: React.ReactNode;
  /** Plain help, where nothing has a character: a question mark, and words with nobody's name in them. */
  isHelp?: boolean;
  name: string;
};

export function useTutorIdentity(buddy: LearnBuddy | null | undefined): TutorIdentity {
  const t = useExtracted();
  const resolved = resolveLearnBuddy(buddy ?? null);
  const name = useBuddyName(resolved);

  return buddy === undefined
    ? { avatar: null, buddy: null, figure: null, name: t("Your buddy") }
    : {
        avatar: <BuddyArt buddy={resolved} className="size-8" view="face" />,
        buddy: resolved,
        figure: <BuddyArt buddy={resolved} className="[--buddy-height:--spacing(24)]" fit="ink" />,
        name,
      };
}

/** Help with no buddy, for a lesson a company gives. */
export function useHelpIdentity(): TutorIdentity {
  const t = useExtracted();

  return {
    // The places that draw a face give it their own box, so the glyph sits in one and stays beside its words.
    avatar: (
      <span className="flex items-center justify-center">
        <MessageCircleQuestionIcon className="size-4" />
      </span>
    ),
    buddy: null,
    figure: <MessageCircleQuestionIcon className="size-6" />,
    isHelp: true,
    name: t({
      description: "[lesson-help] Name of the help inside a lesson, on its button and its panel.",
      id: "lessonHelp",
      message: "Help",
    }),
  };
}

export function TutorMessage({
  children,
  identity,
  page = false,
}: {
  children: React.ReactNode;
  identity: TutorIdentity;
  page?: boolean;
}) {
  if (page) {
    return (
      <Message className="text-reading leading-[1.55]">
        <MessageContent>
          <span className="sr-only">{identity.name}</span>
          {children}
        </MessageContent>
      </Message>
    );
  }

  return (
    <Message className="gap-3">
      <span
        aria-hidden="true"
        className="flex size-8 shrink-0 items-center justify-center group-has-[[data-slot=message-scroller-button][data-active=true]]/message-scroller:invisible"
      >
        {identity.avatar}
      </span>
      <MessageContent className="pt-1">
        <span className="sr-only">{identity.name}</span>
        {children}
      </MessageContent>
    </Message>
  );
}
