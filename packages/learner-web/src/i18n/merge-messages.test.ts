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

  it("keeps “e-mail” on one line, inside a precompiled message too", () => {
    expect(
      mergeMessages({
        field: "E-Mail",
        note: ["Sem e-mail: ", ["count", 2, { one: "um e-mail" }]],
        place: "e-commerce",
      }),
    ).toStrictEqual({
      field: "E-\u2060Mail",
      note: ["Sem e-\u2060mail: ", ["count", 2, { one: "um e-\u2060mail" }]],
      place: "e-commerce",
    });
  });

  it("treats precompiled messages as whole messages", () => {
    expect(
      mergeMessages({ greeting: ["Oi ", ["name"]] }, { greeting: ["Olá ", ["name"]] }),
    ).toStrictEqual({ greeting: ["Olá ", ["name"]] });
  });
});
