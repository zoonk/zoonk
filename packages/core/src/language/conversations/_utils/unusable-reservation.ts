import { type LiveCallConnection } from "@zoonk/db";
import { isWithinConnectWindow } from "./live-call-money";

/** Why a reserved call can't be started anymore; null while it can. */
export function unusableReservation({
  connection,
  now,
}: {
  connection: LiveCallConnection;
  now: Date;
}): { status: "connectionExpired" | "connectionUsed" } | null {
  if (connection.state === "reserved") {
    return isWithinConnectWindow({ connection, now }) && connection.deadlineAt > now
      ? null
      : { status: "connectionExpired" };
  }

  return connection.state === "ended" && connection.startedAt === null
    ? { status: "connectionExpired" }
    : { status: "connectionUsed" };
}
