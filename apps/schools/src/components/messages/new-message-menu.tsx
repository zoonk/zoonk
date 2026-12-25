"use client";

import { getNewMessagePath } from "@/lib/family-paths";
import { LearnLink } from "@zoonk/learn/learn-link";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { CalendarClockIcon, PlusIcon, UsersIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** Starts a message with the class it's about, since that's where whoever it's for is. */
export function NewMessageMenu({
  classes,
  hasWholeSchool,
  schoolId,
}: {
  classes: readonly { id: string; name: string }[];
  hasWholeSchool: boolean;
  schoolId: string;
}) {
  const t = useExtracted();
  const router = useRouter();

  const label = t({
    description: "On the page of messages: writes to families.",
    message: "Write",
  });

  if (classes.length === 0) {
    return null;
  }

  return (
    <div className="flex shrink-0 gap-2">
      <LearnLink
        aria-label={t({
          description: "[families] When teachers meet a student's family, one after another.",
          message: "Meetings",
        })}
        className={buttonVariants({ size: "icon-lg", variant: "outline" })}
        href={`/messages/meetings?school=${schoolId}`}
      >
        <CalendarClockIcon aria-hidden="true" />
      </LearnLink>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button icon={<PlusIcon aria-hidden="true" />} size="lg" variant="outline">
              {label}
            </Button>
          }
        />
        <DropdownMenuContent align="end">
          {classes.map(({ id, name }) => (
            <DropdownMenuItem
              key={id}
              onClick={() => router.push(getNewMessagePath({ classId: id }))}
            >
              {name}
            </DropdownMenuItem>
          ))}
          {hasWholeSchool && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => router.push(`/messages/new?school=${schoolId}`)}>
                <UsersIcon aria-hidden="true" />
                {t({
                  description: "A message goes to every family of the school.",
                  message: "Whole school",
                })}
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
