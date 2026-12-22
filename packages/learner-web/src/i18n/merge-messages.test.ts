import { describe, expect, it } from "vitest";
import { mergeMessages } from "./merge-messages";

describe(mergeMessages, () => {
  it("keeps an earlier translation when the later catalog's message is still empty", () => {
    expect(mergeMessages({ login: "Entrar" }, { login: "" })).toStrictEqual({ login: "Entrar" });
  });

  it("merges namespaces key by key", () => {
    expect(
      mergeMessages(
        { feedback: { login: "Package", logout: "Only package" }, title: "Title" },
        { feedback: { help: "Only app", login: "App", logout: "" } },
      ),
    ).toStrictEqual({
      feedback: { help: "Only app", login: "App", logout: "Only package" },
      title: "Title",
    });
  });

  it("treats precompiled messages as whole messages", () => {
    expect(
      mergeMessages({ greeting: ["Oi ", ["name"]] }, { greeting: ["Olá ", ["name"]] }),
    ).toStrictEqual({ greeting: ["Olá ", ["name"]] });
  });
});
