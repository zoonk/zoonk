"use client";

import { acceptAgreementAction } from "@/lib/setup-actions";
import { getSetupPath } from "@/lib/setup-paths";
import { AGREEMENT_VERSION } from "@zoonk/core/schools/schools/agreement-version";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { LearnLink } from "@zoonk/learn/learn-link";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { buttonVariants } from "@zoonk/ui/components/button";
import { Field, FieldGroup, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { safeAsync } from "@zoonk/utils/error";
import { ClockIcon, ShieldCheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState, useTransition } from "react";
import { SendAgreement } from "./send-agreement";
import { StepPage, type StepSchool } from "./step-page";

type Agreement = {
  acceptedAs: string | null;
  acceptedBy: string | null;
  state: "checking" | "confirmed" | "needed" | "refused";
};

const MAX_LENGTH = 80;

/** Someone with the authority says yes to how we keep the records. Our team then checks it's them. */
export function AgreementStep({
  agreement,
  children,
  name: ownName,
  school,
  schoolId,
}: {
  agreement: Agreement;
  /** The agreement's own words. */
  children: React.ReactNode;
  name: string;
  school: StepSchool;
  schoolId: string;
}) {
  const t = useExtracted();
  const router = useRouter();
  const id = useId();
  const onFailed = useChangeSaveFailed();
  const [name, setName] = useState(ownName);
  const [job, setJob] = useState("");
  const [isSaving, startTransition] = useTransition();
  const next = getSetupPath(schoolId, "people");

  function accept() {
    startTransition(async () => {
      const { data } = await safeAsync(() =>
        acceptAgreementAction({ acceptedAs: job, name, schoolId, version: AGREEMENT_VERSION }),
      );

      if (data?.status === "ready") {
        router.push(next);
      } else {
        onFailed();
      }
    });
  }

  if (agreement.state === "checking" || agreement.state === "confirmed") {
    const isConfirmed = agreement.state === "confirmed";

    return (
      <StepPage
        bar={
          <BottomBar>
            <BottomBarActions>
              <EnterLink href={next}>{t("Continue")}</EnterLink>
            </BottomBarActions>
          </BottomBar>
        }
        school={school}
        title={isConfirmed ? t("Your school is confirmed") : t("We’re checking with your school")}
      >
        <p className="flex items-start gap-3 text-sm">
          {isConfirmed ? (
            <ShieldCheckIcon aria-hidden="true" className="text-success size-5 shrink-0" />
          ) : (
            <ClockIcon aria-hidden="true" className="text-muted-foreground size-5 shrink-0" />
          )}
          {isConfirmed
            ? t("You can add families, birth dates and student sign-ins.")
            : t(
                "Until then, add first names and classes. Families, birth dates and student sign-ins open once it’s done.",
              )}
        </p>
      </StepPage>
    );
  }

  return (
    <StepPage
      bar={
        <BottomBar>
          <BottomBarActions
            secondary={
              <LearnLink className={buttonVariants({ size: "xl", variant: "outline" })} href={next}>
                {t({
                  description: "Goes on without agreeing yet. It's asked again later.",
                  message: "Not now",
                })}
              </LearnLink>
            }
          >
            <EnterButton
              busy={isSaving}
              disabled={!name.trim() || !job.trim()}
              enter="host"
              form={id}
              type="submit"
            >
              {t("I agree")}
            </EnterButton>
          </BottomBarActions>
        </BottomBar>
      }
      school={school}
      title={t("Who answers for your students’ records?")}
    >
      <p className="text-sm">
        {t(
          "Only the principal, or whoever signs for the school, can say yes. We check with your school, and until then it holds first names only.",
        )}
      </p>
      <SendAgreement next={next} schoolId={schoolId} />
      {children}
      <form
        id={id}
        onSubmit={(event) => {
          event.preventDefault();

          if (!isSaving) {
            accept();
          }
        }}
      >
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor={`${id}-name`}>{t("Your full name")}</FieldLabel>
            <Input
              autoComplete="name"
              id={`${id}-name`}
              maxLength={MAX_LENGTH}
              onChange={(event) => setName(event.target.value)}
              required
              value={name}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor={`${id}-job`}>{t("Your job at the school")}</FieldLabel>
            <Input
              autoComplete="organization-title"
              id={`${id}-job`}
              maxLength={MAX_LENGTH}
              onChange={(event) => setJob(event.target.value)}
              placeholder={t({
                description: "An example of someone's job at a school, in an empty box.",
                message: "Principal",
              })}
              required
              value={job}
            />
          </Field>
        </FieldGroup>
      </form>
    </StepPage>
  );
}
