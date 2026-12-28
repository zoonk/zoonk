"use client";

import { type OwnDomain } from "@zoonk/core/domains/connect";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { Button } from "@zoonk/ui/components/button";
import { TriangleAlertIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { ConfirmDialog } from "../components/confirm-dialog";

function DomainMark({ state }: Pick<OwnDomain, "state">) {
  if (state === "live") {
    return <DoneMark />;
  }

  return state === "failing" ? (
    <TriangleAlertIcon aria-hidden="true" className="text-warning size-4" />
  ) : (
    <span
      aria-hidden="true"
      className="border-foreground/30 size-3.5 rounded-full border-[1.5px]"
    />
  );
}

function Disconnect({
  hostname,
  isBusy,
  onDisconnect,
  stays,
}: {
  hostname: string;
  isBusy: boolean;
  onDisconnect: () => void;
  stays: string;
}) {
  const t = useExtracted();
  const [isAsking, setIsAsking] = useState(false);

  const label = t({
    description: "Stops using somebody's own web address.",
    message: "Disconnect",
  });

  return (
    <>
      <Button
        aria-label={t("Disconnect {hostname}", { hostname })}
        onClick={() => setIsAsking(true)}
        size="sm"
        variant="outline"
      >
        {label}
      </Button>
      <ConfirmDialog
        busy={isBusy}
        confirm={label}
        description={t({
          description: "{address} is the one their page always has, such as ana.zoonk.me.",
          message: "Links to it stop working. Your page stays at {address}.",
          values: { address: stays },
        })}
        onConfirm={onDisconnect}
        onOpenChange={setIsAsking}
        open={isAsking}
        title={t("Stop using this domain?")}
        variant="destructive"
      />
    </>
  );
}

/** Somebody's own domain and where connecting it stands. What a waiting one needs is under it. */
export function DomainRow({
  domain: { hostname, state },
  isBusy,
  onDisconnect,
  stays,
}: {
  domain: Pick<OwnDomain, "hostname" | "state">;
  isBusy: boolean;
  onDisconnect: () => void;
  /** The address their page keeps without it. */
  stays: string;
}) {
  const t = useExtracted();

  const words = {
    failing: t("We can’t find its DNS records anymore"),
    live: null,
    removing: t("Being disconnected"),
    waiting: null,
  }[state];

  return (
    <ListGroup>
      <ListRow className="items-center">
        <ListRowLeading>
          <DomainMark state={state} />
        </ListRowLeading>
        <ListRowContent>
          <ListRowTitle className="wrap-anywhere">{hostname}</ListRowTitle>
          {words && <ListRowDescription>{words}</ListRowDescription>}
        </ListRowContent>
        {state !== "removing" && (
          <Disconnect
            hostname={hostname}
            isBusy={isBusy}
            onDisconnect={onDisconnect}
            stays={stays}
          />
        )}
      </ListRow>
    </ListGroup>
  );
}
