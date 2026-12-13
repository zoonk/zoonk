import { getCACertificates } from "node:tls";
import { describe, expect, it } from "vitest";
import { trustedRootsFor } from "./trusted-roots";

const defaultCount = getCACertificates("default").length;

describe(trustedRootsFor, () => {
  it.each(["gov.ru", "edu.gov.ru", "www.edu.gov.ru", "EDU.GOV.RU", "edu.gov.ru."])(
    "adds Russia's national root for %s",
    (hostname) => {
      expect(trustedRootsFor(hostname)).toHaveLength(defaultCount + 1);
    },
  );

  it.each(["fipi.ru", "notgov.ru", "gov.ru.example.com", "example.com"])(
    "keeps only the default roots for %s",
    (hostname) => {
      expect(trustedRootsFor(hostname)).toHaveLength(defaultCount);
    },
  );
});
