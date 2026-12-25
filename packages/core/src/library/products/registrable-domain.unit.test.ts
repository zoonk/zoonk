import { describe, expect, it } from "vitest";
import { isHosted, isHostedHelp, toRegistrableDomain } from "./registrable-domain";

describe(toRegistrableDomain, () => {
  it("tells apart two sites hosted on one platform", () => {
    expect(toRegistrableDomain("https://first.github.io/docs")).toBe("first.github.io");
    expect(toRegistrableDomain("https://second.github.io/docs")).toBe("second.github.io");
  });

  it("never takes the platform's own mailbox as proof of a company's help center there", () => {
    expect(toRegistrableDomain("https://acme.zendesk.com/hc")).toBe("acme.zendesk.com");
    expect(toRegistrableDomain("https://www.zendesk.com/pricing")).toBe("zendesk.com");
    expect(isHosted("https://acme.zendesk.com")).toBe(true);
    expect(isHosted("https://help.acme.com")).toBe(false);
    expect(isHostedHelp("https://acme.gitbook.io/docs")).toBe(true);
    expect(isHostedHelp("https://acme.github.io")).toBe(false);
  });
});
