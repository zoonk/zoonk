import { ANGRY_CUSTOMER, HARD_FEEDBACK, TOO_EXPENSIVE } from "@/components/look/face/our-people";
import { NeedField } from "@/components/look/need-field";
import { PracticeFace } from "@/components/look/practice-face";
import { StepPage } from "@/components/steps/step-page";
import { NEED_PARAM } from "@/lib/site-paths";
import { getSeeAction, getStartHref } from "@/lib/start-path";
import { PictureCard, PictureCards } from "@zoonk/learn/_components/picture-card";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getExtracted } from "next-intl/server";
import { TeamsHome } from "./teams-home";

export async function AskNeed({ need }: { need: string }) {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);

  // Each opens by its own words, so these cards never ask a model.
  const ideas = [
    {
      art: <PracticeFace person={ANGRY_CUSTOMER} size="88cqw" />,
      ground: "conversation" as const,
      words: t({
        description:
          "Something a team needs, ending “Our team needs …” and going on from it. Keep the words “angry customers” together.",
        message: "to calm angry customers",
      }),
    },
    {
      art: <PracticeFace person={HARD_FEEDBACK} size="88cqw" />,
      ground: "conversation" as const,
      words: t({
        description:
          "Something a team needs, ending “Our team needs …” and going on from it. Keep the words “hard feedback” together.",
        message: "to give hard feedback",
      }),
    },
    {
      art: <PracticeFace person={TOO_EXPENSIVE} size="88cqw" />,
      ground: "conversation" as const,
      words: t({
        description:
          "Something a team needs, ending “Our team needs …” and going on from it. Keep the words “no to discounts” together.",
        message: "to say no to discounts",
      }),
    },
    {
      picture: getSticker("padlock"),
      words: t({
        description:
          "Something a team needs, ending “Our team needs …” and going on from it. Keep the word “phishing” or its usual name.",
        message: "to spot phishing emails",
      }),
    },
  ];

  return (
    <StepPage mark={<TeamsHome />} title={t("What does your team need?")} wide>
      <NeedField
        action={getSeeAction(locale)}
        defaultValue={need}
        id={NEED_PARAM}
        label={t({
          description:
            "Starts the sentence somebody finishes with what their team has to learn: “Our team needs to handle refunds”, “Our team needs better Excel”.",
          message: "Our team needs",
        })}
        placeholder={t({
          description: "The empty box's example of what a team needs, after “Our team needs”.",
          message: "to calm an angry customer…",
        })}
        size="large"
      />
      <PictureCards fill>
        {ideas.map(({ words, ...card }) => (
          <PictureCard
            key={words}
            open={{ href: getStartHref({ locale, need: words }) }}
            title={words}
            {...card}
          />
        ))}
      </PictureCards>
    </StepPage>
  );
}
