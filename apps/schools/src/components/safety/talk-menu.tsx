"use client";

import { TaskHeaderMenu } from "@zoonk/learn/_components/task-header";
import { LearnLink } from "@zoonk/learn/learn-link";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { HeartHandshakeIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { SigningMenuItem } from "../signing/signing-choice";

const TALK_PATH = "/talk";

/** In the menu of every page a student sees, whatever they're in the middle of. */
export function TalkMenuItem() {
  const t = useExtracted();

  return (
    <DropdownMenuItem render={<LearnLink href={TALK_PATH} />}>
      <HeartHandshakeIcon aria-hidden="true" />
      {t({
        description:
          "Where a student asks for a person at school to talk to, with no reason asked.",
        message: "Need to talk?",
      })}
    </DropdownMenuItem>
  );
}

/** For the shared player's menu, which takes it as a slot. */
export function renderTalkMenuItem() {
  return <TalkMenuItem />;
}

/** For a full-screen task, which has no account menu. */
export function TalkMenu() {
  return (
    <TaskHeaderMenu>
      <SigningMenuItem />
      <TalkMenuItem />
    </TaskHeaderMenu>
  );
}
