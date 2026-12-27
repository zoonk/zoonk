import { describe, expect, it } from "vitest";
import { findPlace } from "../places/find-place";
import { pickStages, toSchoolSearch } from "./official-school";
import { quietName } from "./quiet-name";
import { OFFICIAL_LISTS, type OfficialList } from "./sources";

function read(name: keyof typeof OFFICIAL_LISTS, row: Record<string, string>) {
  const list: OfficialList = OFFICIAL_LISTS[name];
  return list.read(row, findPlace({ code: list.stagesOf }).stages);
}

function keys(code: string, offered: string[]) {
  return pickStages({ offered, stages: findPlace({ code }).stages }).flatMap(({ grades }) =>
    grades.map(({ key }) => key),
  );
}

describe("an official list of schools", () => {
  it.each([
    ["MT. HARLOW CHRISTIAN ACADEMY", "Mt. Harlow Christian Academy"],
    ["ESCOLA MUNICIPAL ANA DO VALE II", "Escola Municipal Ana do Vale II"],
    ["EMEF JARDIM D'OESTE 3", "EMEF Jardim D'Oeste 3"],
    ["St Bede's McArthur School", "St Bede's McArthur School"],
    ["KING'S WOOD JR/SR 1ST ACADEMY", "King's Wood Jr/Sr 1st Academy"],
    ["MCALDER STEM SCHOOL", "McAlder STEM School"],
  ])("reads %s out loud", (shouted, said) => {
    expect(quietName(shouted)).toBe(said);
  });

  it("keeps a working school with what opening it needs, and spells out what people type whole", () => {
    const row = {
      CO_ENTIDADE: "29000001",
      NO_ENTIDADE: "ESC MUN JARDIM CLARO",
      NO_MUNICIPIO: "Serra Clara",
      SG_UF: "BA",
      TP_DEPENDENCIA: "3",
      TP_SITUACAO_FUNCIONAMENTO: "1",
    };

    expect(read("inep", row)).toMatchObject({
      isPublic: true,
      name: "Escola Municipal Jardim Claro",
      number: "29000001",
      place: "BR-BA",
      searchName: "escola municipal jardim claro serra clara ba em jd",
      town: "Serra Clara, BA",
    });

    expect(read("inep", { ...row, TP_SITUACAO_FUNCIONAMENTO: "2" })).toBeNull();
  });

  it.each([
    ["SP", "2", "ANA CLARO PROFA", "EE Professora Ana Claro", "ee"],
    ["SP", "3", "ANA CLARO PROFA EMEF", "EMEF Professora Ana Claro", "escola municipal"],
    ["PR", "2", "RIO CLARO C E C DEEF M PROFIS", "Colégio Estadual do Campo de Rio Claro", "ce"],
    ["PR", "3", "RIO CLARO C M E I", "CMEI Rio Claro", "centro municipal"],
    ["PA", "3", "E M E F S JOSE", "EMEF São José", "emef"],
    [
      "MG",
      "4",
      "COL N SRA DA CONCEICAO LTDA - ME",
      "Colégio Nossa Senhora da Conceição",
      "colegio",
    ],
    ["AM", "3", "ESCOLA MUN EM TEMPO INTEGRAL", "Escola Municipal em Tempo Integral", "em"],
  ])("says a school of %s as its people do", (state, dependency, filed, name, typed) => {
    const line = read("inep", {
      CO_ENTIDADE: "1",
      NO_ENTIDADE: filed,
      NO_MUNICIPIO: "Serra Clara",
      SG_UF: state,
      TP_DEPENDENCIA: dependency,
      TP_SITUACAO_FUNCIONAMENTO: "1",
    });

    expect(line?.name).toBe(name);
    expect(` ${line?.searchName}`).toContain(` ${typed}`);
  });

  it.each([
    ["RIVER OAK EL", "River Oak Elementary", "elementary school"],
    ["EL RIO CLARO H S", "El Rio Claro High School", "hs"],
    ["Mt Alder JHS", "Mt Alder Junior High School", "mount"],
    ["ALDER LEARNING, INC. DBA ALDER ACADEMY LLC", "Alder Academy", "alder"],
  ])("spells out %s", (filed, name, typed) => {
    const line = read("nces", {
      LCITY: "ALDER",
      LSTATE: "OR",
      NCESSCH: "1",
      SCH_NAME: filed,
      UPDATED_STATUS: "1",
    });

    expect(line?.name).toBe(name);
    expect(line?.searchName).toContain(typed);
  });

  it("knows the grades each list means by its own numbers and ages", () => {
    expect(
      read("pss", { HIGR2024: "7", LOGR2024: "3", PINST: "Harbor", PPIN: "1" })?.stages,
    ).toStrictEqual(["1", "2", "K"]);

    const england = {
      EstablishmentName: "Oakfield",
      "EstablishmentStatus (name)": "Open",
      "EstablishmentTypeGroup (code)": "4",
      StatutoryHighAge: "11",
      StatutoryLowAge: "4",
      URN: "1",
    };

    expect(read("gias", england)).toMatchObject({
      isPublic: true,
      place: "GB-ENG",
      stages: ["R", "1", "2", "3", "4", "5", "6"],
    });

    expect(read("gias", { ...england, "EstablishmentStatus (name)": "Closed" })).toBeNull();
  });

  it("gives a school only the grades it teaches, by stage or by grade", () => {
    expect(keys("BR", ["anos-finais"])).toStrictEqual(["6", "7", "8", "9"]);
    expect(keys("US-OR", ["K", "1", "2"])).toStrictEqual(["K", "1", "2"]);
    expect(keys("US-OR", []).length).toBeGreaterThan(12);
  });

  it("searches without accents or marks", () => {
    expect(toSchoolSearch("São João d'Água", "Feira, BA")).toBe("sao joao dagua feira ba");
  });
});
