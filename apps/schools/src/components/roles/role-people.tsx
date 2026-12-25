"use client";

import { endRoleAction } from "@/lib/access-actions";
import { useChange } from "@/lib/use-change";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useFormatIsoDate } from "@zoonk/learn/_utils/iso-date";
import { LearnLink } from "@zoonk/learn/learn-link";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@zoonk/ui/components/alert-dialog";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type ClassChoice, GiveRoleSheet } from "./give-role";
import { type SeenRole } from "./role-table";
import { useRoleProblems } from "./use-role-problems";

type Holder = SeenRole["people"][number];

function HolderRow({
  canChange,
  disabled,
  holder,
  onEnd,
}: {
  canChange: boolean;
  disabled: boolean;
  holder: Holder;
  onEnd: () => void;
}) {
  const t = useExtracted();
  const formatDay = useFormatIsoDate();
  const { className, hasLogin, lastDay, name, studentName } = holder;

  const about = [
    className ?? studentName,
    lastDay &&
      t({
        description: "The last day someone has a role at a school.",
        message: "Until {day}",
        values: { day: formatDay(lastDay) },
      }),
    !hasLogin && t("Hasn’t joined yet"),
  ].filter(Boolean);

  return (
    <ListRow className="items-center">
      <ListRowContent className={about.length > 0 ? "py-2.5" : undefined}>
        <ListRowTitle>{name}</ListRowTitle>
        {about.length > 0 && <ListRowDescription>{about.join(" · ")}</ListRowDescription>}
      </ListRowContent>
      {canChange && (
        <Button
          aria-label={t("Take away this role from {name}", { name })}
          disabled={disabled}
          edge="end"
          onClick={onEnd}
          size="sm"
          type="button"
          variant="ghost"
        >
          {t({ description: "Ends someone's role at a school.", message: "Take away" })}
        </Button>
      )}
    </ListRow>
  );
}

/** Who has the role now. Taking it away is felt with their next tap, so it's asked once. */
export function RolePeople({
  canChange,
  canGive,
  classes,
  role: { people, reach, role },
  schoolId,
  title,
}: {
  canChange: boolean;
  canGive: boolean;
  classes: readonly ClassChoice[];
  role: SeenRole;
  schoolId: string;
  title: string;
}) {
  const t = useExtracted();
  const router = useRouter();
  const why = useRoleProblems();
  const { change, pending } = useChange();
  const [isAdding, setIsAdding] = useState(false);
  const [ending, setEnding] = useState<Holder | null>(null);
  const isWaiting = people.some(({ hasLogin }) => !hasLogin);

  const end = (roleId: string) =>
    change(() => endRoleAction({ roleId, schoolId }), { onDone: () => router.refresh(), why });

  return (
    <PageSection>
      <PageSectionTitle>{t("Who has it")}</PageSectionTitle>
      {people.length > 0 && (
        <ListGroup>
          {people.map((holder) => (
            <HolderRow
              canChange={canChange}
              disabled={pending}
              holder={holder}
              key={holder.id}
              onEnd={() => setEnding(holder)}
            />
          ))}
        </ListGroup>
      )}
      {canChange && (
        <div className="flex flex-wrap gap-2">
          {canGive && (
            <Button
              icon={<PlusIcon aria-hidden="true" />}
              onClick={() => setIsAdding(true)}
              type="button"
              variant="outline"
            >
              {t("Add someone")}
            </Button>
          )}
          {isWaiting && (
            <LearnLink className={buttonVariants({ variant: "outline" })} href="/people/invite">
              {t("Invite them")}
            </LearnLink>
          )}
        </div>
      )}
      {isAdding && (
        <GiveRoleSheet
          classes={classes}
          onClose={() => setIsAdding(false)}
          roles={[{ name: title, reach, role }]}
          schoolId={schoolId}
          title={title}
        />
      )}
      <AlertDialog onOpenChange={(open) => !open && setEnding(null)} open={ending !== null}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("Take away this role from {name}? They’re out of what it opens right away.", {
                name: ending?.name ?? "",
              })}
            </AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Cancel")}</AlertDialogCancel>
            <AlertDialogAction
              enter="off"
              onClick={() => {
                if (ending) {
                  end(ending.id);
                }

                setEnding(null);
              }}
              variant="destructive"
            >
              {t({ description: "Ends someone's role at a school.", message: "Take away" })}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageSection>
  );
}
