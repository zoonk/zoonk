"use client";

import { forgetAnswers } from "@/lib/lesson/forget-answers";
import { PlaceBarAccount, PlaceSideAccount } from "@zoonk/learn/shell/place-account";
import { logout } from "@zoonk/learner-web/lib/logout";
import { TalkMenuItem } from "../safety/talk-menu";

function leave() {
  forgetAnswers();
  void logout();
}

/** A student's own menu, with someone to talk to first in it. */
export function StudentMenu({
  at,
  me: { className, name },
}: {
  at: "bar" | "side";
  me: { className: string | null; name: string };
}) {
  const Account = at === "bar" ? PlaceBarAccount : PlaceSideAccount;

  return (
    <Account onLogout={leave} person={{ email: className ?? name, name }}>
      <TalkMenuItem />
    </Account>
  );
}
