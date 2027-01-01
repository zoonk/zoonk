"use client";

import { MoreMenu } from "@/components/more-menu";
import { getSituationPagePath } from "@/lib/practice-paths";
import { type seeSituationPage } from "@zoonk/core/practice/situations";
import { LearnLink } from "@zoonk/learn/learn-link";
import { DropdownMenuItem, DropdownMenuSwitchItem } from "@zoonk/ui/components/dropdown-menu";
import { getFirstName } from "@zoonk/utils/first-name";
import { DoorOpenIcon, MessageCircleIcon, PencilIcon, PhoneIcon, PhoneOffIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { openSituationAction, saveSituationAction } from "./situation-actions";
import { usePracticeAction } from "./use-practice-action";
import { useTry } from "./use-try";

type Situation = z.output<typeof seeSituationPage.output>;

/** Everything about somebody to practice with that isn't giving them. */
export function PersonMenu({
  company,
  situation: { channels, costs, id, inUse, isOpen, isTested, page },
}: {
  company: string;
  situation: Situation;
}) {
  const t = useExtracted();
  const save = usePracticeAction();
  const { isBusy, talk } = useTry({ company, situationId: id });
  const name = getFirstName(page.person.name);
  const byPhone = channels.includes("phone");

  return (
    <MoreMenu busy={isBusy}>
      <DropdownMenuItem
        render={<LearnLink href={`${getSituationPagePath({ company, situationId: id })}/edit`} />}
      >
        <PencilIcon aria-hidden="true" />
        {t({
          description:
            "In the menu of a made-up person people practice with: opens everything written about them, to change it. {name} is them, such as Diane.",
          message: "Change {name}",
          values: { name },
        })}
      </DropdownMenuItem>
      {costs.chatsOn && (
        <DropdownMenuItem onClick={() => talk("chat")}>
          <MessageCircleIcon aria-hidden="true" />
          {t({
            description:
              "In the menu of a made-up person people practice with: whoever writes them tries a chat. {name} is them, such as Diane.",
            message: "Write to {name}",
            values: { name },
          })}
        </DropdownMenuItem>
      )}
      {costs.callsOn && byPhone && (
        <DropdownMenuItem onClick={() => talk("phone")}>
          <PhoneIcon aria-hidden="true" />
          {t({
            description:
              "In the menu of a made-up person people practice with: whoever writes them tries a call. {name} is them, such as Diane.",
            message: "Call {name}",
            values: { name },
          })}
        </DropdownMenuItem>
      )}
      <DropdownMenuSwitchItem
        checked={isOpen}
        disabled={save.isBusy || !(isTested || inUse || isOpen)}
        onCheckedChange={(next) =>
          save.run(() => openSituationAction({ company, isOpen: next, situationId: id }))
        }
      >
        <DoorOpenIcon aria-hidden="true" />
        {t({
          description:
            "A switch: anybody at the company may practice this conversation without being given it.",
          message: "Anybody can practice it",
        })}
      </DropdownMenuSwitchItem>
      <DropdownMenuSwitchItem
        checked={!byPhone}
        disabled={save.isBusy}
        onCheckedChange={(isChatOnly) =>
          save.run(() =>
            saveSituationAction({
              channels: isChatOnly ? ["chat"] : ["phone", "chat"],
              company,
              page,
              situationId: id,
            }),
          )
        }
      >
        <PhoneOffIcon aria-hidden="true" />
        {t({
          description: "A switch: this conversation can't be practiced by phone.",
          message: "Only by chat",
        })}
      </DropdownMenuSwitchItem>
    </MoreMenu>
  );
}
