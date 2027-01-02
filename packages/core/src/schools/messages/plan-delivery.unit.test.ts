import { describe, expect, it } from "vitest";
import { type DeliveryTry } from "./delivery-tries";
import { listWaysToReach, planDelivery } from "./plan-delivery";
import { afterQuietHours } from "./quiet-hours";

const NOW = new Date("2026-09-08T14:00:00Z");
const ago = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000);

const contact = (channel: "call" | "email" | "text" | "whatsapp", extra = {}) => ({
  address: channel,
  agreedAt: null,
  channel,
  id: channel,
  returnedAt: null,
  stoppedAt: null,
  ...extra,
});

const tried = (contactId: string, result: DeliveryTry["result"], minutes: number): DeliveryTry => ({
  at: ago(minutes),
  channel: "email",
  contactId,
  id: `${contactId}-${minutes}`,
  providerId: null,
  result,
});

const busy = (count: number, minutes: number) =>
  Array.from({ length: count }, () => tried("text", "busy", minutes));

describe(listWaysToReach, () => {
  const channels = new Set(["email", "text", "whatsapp"] as const);

  it("takes WhatsApp only from someone who said yes, and never a phone that said stop", () => {
    const ways = (contacts: ReturnType<typeof contact>[]) =>
      listWaysToReach({ channels, contacts }).map(({ id }) => id);

    expect(ways([contact("email"), contact("whatsapp"), contact("text")])).toStrictEqual([
      "text",
      "email",
    ]);

    expect(ways([contact("email"), contact("whatsapp", { agreedAt: NOW })])).toStrictEqual([
      "whatsapp",
      "email",
    ]);

    expect(
      ways([
        contact("text", { stoppedAt: NOW }),
        contact("email", { returnedAt: NOW }),
        contact("call"),
      ]),
    ).toStrictEqual([]);
  });

  it("doesn't offer a channel whose account doesn't exist", () => {
    const contacts = [contact("whatsapp", { agreedAt: NOW }), contact("text"), contact("email")];
    const ways = listWaysToReach({ channels: new Set(["email"] as const), contacts });

    expect(ways.map(({ id }) => id)).toStrictEqual(["email"]);
  });
});

describe(planDelivery, () => {
  const ways = [contact("text"), contact("email")];

  const plan = (tries: DeliveryTry[], extra = {}) => {
    const next = planDelivery({ isOpened: false, isUrgent: true, now: NOW, tries, ways, ...extra });

    return next.what === "send" ? `send ${next.contact.id}` : next.what;
  };

  it("never sends one try twice, and goes on when nobody knows what became of it", () => {
    expect(plan([])).toBe("send text");
    expect(plan([tried("text", null, 0.5)])).toBe("wait");
    expect(plan([tried("text", null, 2)])).toBe("lookUp");
    expect(plan([tried("text", "unknown", 2)])).toBe("send email");
    expect(plan([tried("text", "gone", 2), tried("email", "refused", 1)])).toBe("unreached");
  });

  it("waits half an hour to be opened, and only when it can't wait longer", () => {
    expect(plan([tried("text", "sent", 29)])).toBe("wait");
    expect(plan([tried("text", "sent", 30)])).toBe("send email");
    expect(plan([tried("text", "sent", 90)], { isOpened: true })).toBe("done");
    expect(plan([tried("text", "sent", 90)], { isUrgent: false })).toBe("done");
  });

  it("asks a busy provider again, a little later each time, then goes another way", () => {
    expect(plan(busy(1, 0.5))).toBe("wait");
    expect(plan(busy(1, 1))).toBe("send text");
    expect(plan(busy(3, 2))).toBe("wait");
    expect(plan(busy(5, 6))).toBe("send email");
  });
});

describe(afterQuietHours, () => {
  const quiet = { from: "20:00", to: "07:00" };

  const at = (now: string, timeZone = "America/Sao_Paulo", hours = quiet) =>
    afterQuietHours({ now: new Date(now), quiet: hours, timeZone }).toISOString();

  it("holds a message until the school's own morning, whatever the server's clock says", () => {
    expect(at("2026-09-08T22:59:00Z")).toBe("2026-09-08T22:59:00.000Z");
    expect(at("2026-09-08T23:00:00Z")).toBe("2026-09-09T10:00:00.000Z");
    expect(at("2026-09-09T05:00:00Z")).toBe("2026-09-09T10:00:00.000Z");
    expect(at("2026-09-09T10:00:00Z")).toBe("2026-09-09T10:00:00.000Z");
  });

  it("keeps the hour on the night the clocks change", () => {
    // Portland goes back an hour on November 1, 2026: 7:00 that morning is 15:00 in UTC, not 14:00.
    expect(at("2026-11-01T06:00:00Z", "America/Los_Angeles")).toBe("2026-11-01T15:00:00.000Z");

    // In Chicago that night 1:30 comes twice, and the second 1:10 waits for the second one.
    const early = { from: "20:00", to: "01:30" };

    expect(at("2026-11-01T06:10:00Z", "America/Chicago", early)).toBe("2026-11-01T06:30:00.000Z");
    expect(at("2026-11-01T07:10:00Z", "America/Chicago", early)).toBe("2026-11-01T07:30:00.000Z");
  });
});
