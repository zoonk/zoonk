"use client";

import { TextField } from "@/components/app/text-field";
import { acceptAgreementAction } from "@/lib/setup-actions";
import { AGREEMENT_VERSION } from "@zoonk/core/schools/schools/agreement-version";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { LearnLink } from "@zoonk/learn/learn-link";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { FieldGroup } from "@zoonk/ui/components/field";
import { safeAsync } from "@zoonk/utils/error";
import { ClockIcon, ShieldCheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState, useTransition } from "react";
import { SendAgreement } from "./send-agreement";
import { StepBack } from "./step-back";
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
  const [signing, setSigning] = useState(false);
  const [name, setName] = useState(ownName);
  // Whoever opens a school runs it, nearly always, and can write something else.
  const [job, setJob] = useState(t({ description: "A job at a school.", message: "Principal" }));
  const [isSaving, startTransition] = useTransition();
  const next = "/today";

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
            ? t("You can add families, birth dates and student logins.")
            : t(
                "Until then, add first names and classes. Families, birth dates and student logins open once it’s done.",
              )}
        </p>
      </StepPage>
    );
  }

  if (!signing) {
    return (
      <StepPage
        school={school}
        picture="records"
        title={t("Who signs for your school?")}
        bar={
          <BottomBar>
            <LearnLink className={buttonVariants({ size: "xl", variant: "ghost" })} href={next}>
              {t({
                description: "Goes on without agreeing yet. It's asked again later.",
                message: "Not now",
              })}
            </LearnLink>
          </BottomBar>
        }
      >
        <div className="flex flex-col gap-3">
          <Button size="xl" variant="outline" onClick={() => setSigning(true)}>
            {t("I do")}
          </Button>
          <SendAgreement next={next} schoolId={schoolId} />
        </div>
      </StepPage>
    );
  }

  return (
    <StepPage
      bar={
        <BottomBar>
          <BottomBarActions>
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
      picture="worksheet"
      start={<StepBack onBack={() => setSigning(false)} />}
      title={t("Who answers for your students’ records?")}
    >
      <p className="text-sm">
        {t(
          "Only the principal, or whoever signs for the school, can say yes. We check with your school, and until then it holds first names only.",
        )}
      </p>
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
          <TextField
            autoComplete="name"
            label={t("Full name")}
            maxLength={MAX_LENGTH}
            onChange={setName}
            required
            value={name}
          />
          <TextField
            autoComplete="organization-title"
            label={t("Your job at the school")}
            maxLength={MAX_LENGTH}
            onChange={setJob}
            required
            value={job}
          />
        </FieldGroup>
      </form>
    </StepPage>
  );
}
