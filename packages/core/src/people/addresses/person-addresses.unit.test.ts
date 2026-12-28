import { describe, expect, it } from "vitest";
import { readPersonHost, toPersonAddresses, toPersonHost } from "./person-addresses";

describe("someone's own address", () => {
  it.each(["ana", "ana_souza", "a__b", "2024"])("opens %s and nobody else", (username) => {
    const host = toPersonHost(username) ?? "";

    expect(readPersonHost(host)).toBe(username);
    expect(readPersonHost(`${host}:3005`)).toBe(username);
  });

  it.each(["_ana", "ana_", "xn__80ak6aa92e"])(
    "isn't given to %s, which can't be a host",
    (name) => {
      expect(toPersonHost(name)).toBeNull();
    },
  );

  it.each([
    "zoonk.me",
    "ana.zoonk.com",
    "ana_souza.zoonk.me",
    "xn--80ak6aa92e.zoonk.me",
    "a.b.zoonk.me",
  ])("reads no name in %s", (host) => {
    expect(readPersonHost(host)).toBeNull();
  });

  it.each([
    { domain: null, isSubscriber: false, opens: "zoonk.com/@ana", username: "ana" },
    { domain: null, isSubscriber: true, opens: "ana.zoonk.me", username: "ana" },
    { domain: null, isSubscriber: true, opens: "zoonk.com/@_ana", username: "_ana" },
    { domain: "ana.com", isSubscriber: true, opens: "ana.com", username: "_ana" },
    { domain: "ana.com", isSubscriber: false, opens: "zoonk.com/@ana", username: "ana" },
  ])("opens at $opens", ({ opens, ...facts }) => {
    expect(toPersonAddresses(facts).open.label).toBe(opens);
  });
});
