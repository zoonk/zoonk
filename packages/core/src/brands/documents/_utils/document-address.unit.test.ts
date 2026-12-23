import { describe, expect, it } from "vitest";
import { toDocumentAddress, toGithubFolder } from "./document-address";

describe(toDocumentAddress, () => {
  it("names a site by its address and a repository by its folder", () => {
    expect(toDocumentAddress("www.halden.example/help/")).toStrictEqual({
      origin: "site",
      title: "halden.example/help",
      url: "https://www.halden.example/help/",
    });

    expect(
      toDocumentAddress("https://github.com/halden/examples/tree/main/docs/fitting"),
    ).toMatchObject({ origin: "github", title: "halden/examples/docs/fitting" });
  });

  it("takes an address with a broken escape as it's written", () => {
    expect(toDocumentAddress("halden.example/caf%E9")).toMatchObject({
      title: "halden.example/caf%E9",
    });
  });

  it("refuses an address only somebody inside a network could open", () => {
    expect(
      [
        "localhost:3000",
        "http://10.0.0.8/wiki",
        "https://wiki.internal/a",
        "ftp://halden.example/wiki",
        "https://user:pass@halden.example",
      ].map((url) => toDocumentAddress(url)),
    ).toStrictEqual([null, null, null, null, null]);
  });
});

describe(toGithubFolder, () => {
  it("reads one file or a person's page as no folder", () => {
    expect(
      [
        "https://github.com/halden",
        "https://github.com/halden/examples/blob/main/a.md",
        "https://halden.example/a/b",
      ].map((url) => toGithubFolder(url)),
    ).toStrictEqual([null, null, null]);
  });
});
