import { StepPage } from "@/components/steps/step-page";
import { BoxSubmitWide } from "@/components/try/ask-submit";
import { NEED_PARAM } from "@/lib/site-paths";
import { getSeeAction, getStartHref } from "@/lib/start-path";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { MessagesSquareIcon, ShieldCheckIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { TeamsHome } from "./teams-home";

const FIELD_ID = "team-need";
const FORM_ID = "team-need-form";

/** The box alone, for whoever came with nothing typed, or with a sentence that somebody has to read first. */
export async function AskNeed({ need }: { need: string }) {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);

  // Each opens by its own words, so these rows never ask a model.
  const ideas = [
    {
      icon: MessagesSquareIcon,
      words: t({
        description:
          "Something a team needs, ending “Our team needs to”. Keep the words “angry customers” together.",
        message: "calm angry customers",
      }),
    },
    {
      icon: MessagesSquareIcon,
      words: t({
        description:
          "Something a team needs, ending “Our team needs to”. Keep the words “hard feedback” together.",
        message: "give hard feedback",
      }),
    },
    {
      icon: ShieldCheckIcon,
      words: t({
        description:
          "Something a team needs, ending “Our team needs to”. Keep the word “phishing” or its usual name.",
        message: "spot phishing emails",
      }),
    },
  ];

  return (
    <StepPage
      bar={
        <BottomBar>
          <BottomBarActions>
            <BoxSubmitWide form={FORM_ID}>
              {t({
                description:
                  "The button beside “Our team needs …”: it shows the course for what was typed, before any account.",
                message: "See it",
              })}
            </BoxSubmitWide>
          </BottomBarActions>
        </BottomBar>
      }
      mark={<TeamsHome />}
      title={t("What does your team need?")}
    >
      <form action={getSeeAction(locale)} id={FORM_ID} method="post">
        <Field>
          <FieldLabel htmlFor={FIELD_ID}>
            {t({
              description:
                "Starts the sentence somebody finishes with what their team has to be able to do.",
              message: "Our team needs to",
            })}
          </FieldLabel>
          <Input
            autoComplete="off"
            defaultValue={need}
            enterKeyHint="go"
            id={FIELD_ID}
            maxLength={200}
            name={NEED_PARAM}
            required
          />
        </Field>
      </form>
      <PageSection>
        <PageSectionTitle>
          {t({
            description: "Title over a few things other teams need, each one press away.",
            message: "Or try one of these",
          })}
        </PageSectionTitle>
        <ListGroup>
          {ideas.map(({ icon: Icon, words }) => (
            <ListRowLink href={getStartHref({ locale, need: words })} key={words} prefetch={false}>
              <ListRowIcon>
                <Icon />
              </ListRowIcon>
              <ListRowContent>
                <ListRowTitle className="first-letter:uppercase">{words}</ListRowTitle>
              </ListRowContent>
            </ListRowLink>
          ))}
        </ListGroup>
      </PageSection>
    </StepPage>
  );
}
