import { describe, expect, it } from "vitest";
import { type Place } from "../../requirements/where";
import { findNamedLaw } from "./named-law";

const RECIFE: Place = { country: "BR", region: "PE" };
const BERLIN: Place = { country: "DE" };
const NOTHING: ReadonlySet<string> = new Set();

const find = (title: string, place = RECIFE, listedIds = NOTHING) =>
  findNamedLaw(title, { listedIds, place })?.id ?? null;

describe(findNamedLaw, () => {
  it.each([
    ["NR-32", "br-health-services"],
    ["Curso NR 32 (reciclagem)", "br-health-services"],
    ["nr35", "br-heights"],
    ["LGPD", "br-personal-data"],
    ["assédio", "br-harassment"],
    ["Treinamento Lei 14.457", "br-harassment"],
    ["CIPA 2026", "br-cipa"],
    ["NR-17 Anexo II", "br-call-center"],
  ])("knows the law “%s” names in Recife", (title, cardId) => {
    expect(find(title)).toBe(cardId);
  });

  it.each([
    "Integração",
    "Segurança do paciente",
    "Primeiro dia",
    "NR-3",
    "NR-320",
    "NR-32 e NR-35",
    "Nossa política de LGPD",
    "NR-17",
  ])("leaves “%s” by its own name", (title) => {
    expect(find(title)).toBeNull();
  });

  it("is the law of the company’s own place, and never another’s", () => {
    expect(find("DSGVO", BERLIN)).toBe("eu-personal-data");
    expect(find("NR-32", BERLIN)).toBeNull();
    expect(find("HIPAA")).toBeNull();
  });

  it("takes the one on the list where a name is that of several", () => {
    expect(find("Unterweisung 2026", BERLIN)).toBeNull();
    expect(find("Unterweisung 2026", BERLIN, new Set(["eu-job-safety"]))).toBe("eu-job-safety");
    expect(find("NR-17", RECIFE, new Set(["br-lifting"]))).toBe("br-lifting");
  });
});
