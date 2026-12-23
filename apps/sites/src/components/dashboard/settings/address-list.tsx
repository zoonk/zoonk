import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { TriangleAlertIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { DisconnectDomain } from "./own-domain";

export type OwnAddress = {
  hostname: string;
  id: string;
  state: "failing" | "live" | "removing" | "waiting";
};

function AddressMark({ state }: Pick<OwnAddress, "state">) {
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

/** Where the page lives: the address it always has, then the company's own. */
export function AddressList({ address, own }: { address: string; own: OwnAddress | null }) {
  const t = useExtracted();

  const words = {
    failing: t("We can’t find its DNS records anymore"),
    live: null,
    removing: t("Being disconnected"),
    waiting: t("Waiting for your DNS records"),
  };

  return (
    <ListGroup>
      <ListRow>
        <ListRowLeading>
          <DoneMark />
        </ListRowLeading>
        <ListRowContent>
          <ListRowTitle>{address}</ListRowTitle>
        </ListRowContent>
      </ListRow>
      {own && (
        <ListRow className="items-center">
          <ListRowLeading>
            <AddressMark state={own.state} />
          </ListRowLeading>
          <ListRowContent>
            <ListRowTitle className="wrap-anywhere">{own.hostname}</ListRowTitle>
            {words[own.state] && <ListRowDescription>{words[own.state]}</ListRowDescription>}
          </ListRowContent>
          {own.state !== "removing" && <DisconnectDomain hostname={own.hostname} id={own.id} />}
        </ListRow>
      )}
    </ListGroup>
  );
}
