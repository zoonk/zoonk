"use client";

import { ClassCircle } from "@/components/look/class-circle";
import { Door, Doors } from "@/components/look/doors";
import { StepBack } from "@/components/setup/step-back";
import { StepPage, type StepSchool } from "@/components/setup/step-page";
import { useImportChange } from "@/components/setup/use-import-change";
import { getClassKeysPath } from "@/lib/class-paths";
import { getClassPath } from "@/lib/school-paths";
import { undoImportAction } from "@/lib/setup-actions";
import { getSetupPath } from "@/lib/setup-paths";
import { type SeenImport } from "@zoonk/core/schools/imports/see-import";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useState } from "react";

export function AddedLanguages({
  about,
  asksLogins,
  school,
  seen,
}: {
  about: { schoolId: string; importId: string };
  /** A teacher alone asks for it before there are any cards. */
  asksLogins: boolean;
  school: StepSchool;
  seen: SeenImport;
}) {
  const t = useExtracted();
  const router = useRouter();
  const { change, pending } = useImportChange();
  const [printing, setPrinting] = useState(false);
  const classes = seen.savedClasses ?? [];
  const [first] = classes;

  const print =
    first && classes.length === 1
      ? { href: getClassKeysPath(first.id) }
      : { onClick: () => setPrinting(true) };

  return (
    <StepPage
      back={printing ? undefined : { href: "/classes", label: t("Classes") }}
      start={printing && <StepBack onBack={() => setPrinting(false)} />}
      title={printing ? t("Which class?") : t("Your classes are here")}
      picture={printing ? "loginCard" : "wall"}
      school={school}
      wide
    >
      <Doors>
        {!printing &&
          first &&
          (asksLogins ? (
            <Door
              kind="loginCode"
              open={{ href: getSetupPath(about.schoolId, "students") }}
              title={t("Let your students log in")}
            />
          ) : (
            <Door kind="loginCard" title={t("Print the login cards")} open={print} />
          ))}
        {classes.map(({ id, name }) => (
          <Door
            key={id}
            art={<ClassCircle isNamed name={name} size="100cqw" />}
            title={name}
            open={{ href: printing ? getClassKeysPath(id) : getClassPath(id) }}
          />
        ))}
      </Doors>
      {!printing && seen.undoUntil && (
        <Button
          className="self-center"
          busy={pending}
          variant="ghost"
          onClick={() =>
            change(
              () => undoImportAction(about),
              () => router.replace("/classes/duolingo"),
            )
          }
        >
          {t("Undo")}
        </Button>
      )}
    </StepPage>
  );
}
