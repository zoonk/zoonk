import { describe, expect, it } from "vitest";
import { lawCards } from "../../requirements/requirements";
import { isTheirOwn, listLawSubjects } from "./law-words";

const NAMES = lawCards.flatMap(({ id, name, subject }) =>
  Object.entries(name).map(([language, words]) => ({ id, language, subject, words })),
);

describe(listLawSubjects, () => {
  it.each(NAMES)("finds $id by its own name in $language, “$words”", ({ subject, words }) => {
    expect(listLawSubjects(words)).toContain(subject);
  });

  it.each([
    ["higiene na padaria", "food"],
    ["Higiene", "food"],
    ["manter a cozinha limpa: limpeza e higiene", "food"],
    ["higiene na nossa padaria", "food"],
    ["boas práticas para restaurantes", "food"],
    ["hygiene in a bakery", "food"],
    ["prevenir o assédio", "harassment"],
    ["evitar el acoso", "harassment"],
    ["golpes no WhatsApp", "phishing"],
    ["sichere Passwörter", "phishing"],
    ["choisir de bons mots de passe", "phishing"],
    ["riconoscere un’email truffa", "phishing"],
    ["bezpieczne hasła", "phishing"],
    ["Datenschutz verstehen", "customerData"],
    ["protéger les données des clients", "customerData"],
    ["protección de datos", "customerData"],
    ["protezione dei dati", "customerData"],
    ["ochrona danych", "customerData"],
    ["prevención de riesgos laborales", "jobSafety"],
    ["Arbeitsschutz", "jobSafety"],
    ["sécurité au travail", "jobSafety"],
    ["sicurezza sul lavoro", "jobSafety"],
    ["szkolenie BHP", "jobSafety"],
    ["Korruption vermeiden", "corruption"],
    ["uso de EPI", "protectiveEquipment"],
    ["dirigir empilhadeira", "forklifts"],
    ["carretilla elevadora", "forklifts"],
    ["manipulador de alimentos", "food"],
    ["primeros auxilios", "firstAid"],
    ["COSHH", "chemicals"],
    ["moving and handling", "lifting"],
    ["safeguarding adults", "careWork"],
    ["paediatric first aid", "childcare"],
    ["Jährliche Sicherheitsunterweisung", "jobSafety"],
    ["Unterweisung 2026", "jobSafety"],
    ["toolbox talk", "jobSafety"],
    ["charla de seguridad", "jobSafety"],
    ["treinamento de segurança", "jobSafety"],
    ["formation sécurité", "jobSafety"],
    ["formazione generale lavoratori", "jobSafety"],
    ["instruktaż stanowiskowy", "jobSafety"],
    ["Sicherheit im Büro", "safetyBasics"],
    ["treinamento NR-1", "safetyBasics"],
    ["treinamento da CIPA", "safetyCommittee"],
    ["NR-5", "safetyCommittee"],
    ["treinamento NR-17", "lifting"],
    ["curso NR-35", "heights"],
  ])("hears what “%s” is about", (words, subject) => {
    expect(listLawSubjects(words)).toContain(subject);
  });

  it.each([
    "higiene do sono",
    "clean code",
    "IA para vendas",
    "use Excel better",
    "presentes e decoração",
    "speak English with customers",
    "abrir a padaria às seis",
    "heat map of our sales",
    "levantar o ânimo da equipe",
  ])("is sure of nothing in “%s”", (words) => {
    expect(listLawSubjects(words)).toStrictEqual([]);
  });
});

describe("a word that can mean another course, typed alone", () => {
  it.each([
    ["Higiene", "food"],
    ["máquinas", "machines"],
    ["NR-17", "callCenter"],
  ])("offers one for “%s” in a list, and opens none by itself", (words, subject) => {
    expect(listLawSubjects(words)).toContain(subject);
    expect(listLawSubjects(words, { isSure: true })).toStrictEqual([]);
  });
});

describe(isTheirOwn, () => {
  it.each(["learn our privacy policy", "nosso jeito de trocar senhas", "das neue Kassensystem"])(
    "hears the company's own in “%s”",
    (words) => {
      expect(isTheirOwn(words)).toBe(true);
    },
  );

  it.each([
    "higiene na nossa padaria",
    "food safety for new employees",
    "harassment training in New York",
    "hygiene nos restaurantes",
  ])("hears only who it's for in “%s”", (words) => {
    expect(isTheirOwn(words)).toBe(false);
  });
});
