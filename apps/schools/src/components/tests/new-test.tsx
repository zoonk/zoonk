"use client";

import { getTestPath } from "@/lib/school-paths";
import { makeTestAction } from "@/lib/tests/test-actions";
import { useChange } from "@/lib/use-change";
import { readName } from "@zoonk/core/schools/places/read-name";
import { type ClassToTest } from "@zoonk/core/schools/tests/get-test";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useTestReasons } from "./use-test-reasons";

/** Starts a test of one of their classes, from what was taught in it. Somebody with several says which. */
export function NewTest({
  classes,
  isMain = false,
}: {
  classes: readonly ClassToTest[];
  /** On a cover, where it's the one thing to do. */
  isMain?: boolean;
}) {
  const t = useExtracted();
  const router = useRouter();
  const language = useAppLocale();
  const { change, pending } = useChange(useTestReasons());
  const [only, ...others] = classes;

  const name = ({ subjectName }: ClassToTest) =>
    readName({ language, languages: [], name: subjectName });

  const make = (to: ClassToTest) =>
    change(
      () =>
        makeTestAction({
          classSubjectId: to.classSubjectId,
          isFirst: false,
          title: t({
            description: "A new test's name. {subject} is a school subject, such as Math.",
            message: "{subject} test",
            values: { subject: name(to) },
          }),
        }),
      { onDone: ({ assignmentId }) => router.push(getTestPath(assignmentId)) },
    );

  const variant = isMain ? "default" : "outline";

  const inside = (
    <>
      <PlusIcon aria-hidden="true" data-icon="inline-start" />
      {t("New test")}
    </>
  );

  if (!only) {
    return null;
  }

  if (others.length === 0) {
    return (
      <Button busy={pending} onClick={() => make(only)} size="lg" variant={variant}>
        {inside}
      </Button>
    );
  }

  const isMixed = new Set(classes.map(({ subjectKey }) => subjectKey)).size > 1;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button busy={pending} size="lg" variant={variant} />}>
        {inside}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {classes.map((one) => (
          <DropdownMenuItem key={one.classSubjectId} onClick={() => make(one)}>
            {isMixed ? `${one.className} · ${name(one)}` : one.className}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
