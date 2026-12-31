import { describe, expect, it } from "vitest";
import { siteAddress } from "./host";

describe(siteAddress, () => {
  it("uses the same tenant for equivalent DNS authorities", () => {
    expect(siteAddress("CEDAR.ZOONK.APP.:443")).toStrictEqual({
      hostname: "cedar.zoonk.app",
      slug: "cedar",
    });

    expect(siteAddress("cedar.localhost:3203")?.slug).toBe("cedar");

    expect(siteAddress("learn.cedar.example")).toStrictEqual({
      hostname: "learn.cedar.example",
      slug: null,
    });

    expect(siteAddress("learn.zoonk.com")).toStrictEqual({
      hostname: "learn.zoonk.com",
      slug: null,
    });
  });

  it.each([
    "www.zoonk.app",
    "api.zoonk.app",
    "mail.zoonk.app",
    "admin.zoonk.app",
    "new.zoonk.app",
    "schools.zoonk.app",
    "teams.zoonk.app",
    "a.b.zoonk.app",
    "zoonk.app",
    "zoonk.com",
    "www.zoonk.com",
    "api.zoonk.com",
    "a.b.zoonk.com",
    "learn.zoonk.dev",
    "127.0.0.1",
    "127.1",
    "[::1]",
    "0x7f000001",
    "cedar.zoonk.app..",
    "cedar.zoonk.app%2Fother.example",
    "cedar.zoonk.app@other.example",
    "cedar.zoonk.app,other.example",
  ])("refuses %s as a site", (host) => {
    expect(siteAddress(host)).toBeNull();
  });
});
