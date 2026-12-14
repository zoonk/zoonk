import { describe, expect, it } from "vitest";
import { checkCatalogs } from "./check.ts";
import { type Catalog, type PackageName, addressOf } from "./groups.ts";

function catalog(
  packageName: PackageName,
  messages: (Partial<Catalog["messages"][number]> & { english: string })[],
): Catalog {
  return {
    locales: ["de", "pt"],
    messages: messages.map((message, index) => ({
      comment: "",
      id: `${packageName}-${index}`,
      translations: {},
      ...message,
    })),
    name: packageName,
    packageName,
  };
}

function summary(catalogs: Catalog[]) {
  return checkCatalogs(catalogs).problems.map((problem) => {
    if (problem.kind === "wordings") {
      return {
        kind: problem.kind,
        locale: problem.locale,
        wordings: problem.wordings.map(({ text, occurrences }) => [
          text,
          occurrences.map((occurrence) => addressOf(occurrence)),
        ]),
      };
    }

    if (problem.kind === "unmarked") {
      return {
        kind: problem.kind,
        unmarked: problem.unmarked.map((occurrence) => addressOf(occurrence)),
      };
    }

    if (problem.kind === "branch") {
      return {
        address: addressOf(problem.copy.native),
        kind: problem.kind,
        locale: problem.locale,
      };
    }

    return { address: problem.address, kind: problem.kind };
  });
}

describe(checkCatalogs, () => {
  it("flags gendered invitations even when copies agree, without flagging a ready object", () => {
    const messages = [
      {
        english: "Try another one when you're ready.",
        translations: {
          it: "Riprova quando sei pronta.",
          pl: "Spróbuj, kiedy będziesz gotowy.",
          pt: "Tente outro quando estiver pronto.",
        },
      },
      {
        english: "Ready when you are: {next}",
        translations: {
          it: "Quando vuoi, è tutto pronto: {next}",
          pt: "Quando você estiver pronta: {next}",
        },
      },
      {
        english: "Ready to continue: {next}",
        translations: { pt: "Pronto para continuar: {next}" },
      },
      { english: "Ready to continue", translations: { pt: "Tudo pronto para continuar" } },
      { english: "Are you ready?", translations: { pt: "Você está pronta?" } },
      { english: "See if you're ready.", translations: { it: "Scopri se sei preparato." } },
      { english: "When you’re ready", translations: { pt: "Quando quiser" } },
      { english: "Study to be ready.", translations: { pt: "Estude para você ficar preparade." } },
      {
        english: "When you’re ready, your plan is ready too.",
        translations: { pt: "Quando quiser, seu plano está pronto também." },
      },
      {
        english: "Your mock opens when it's ready.",
        translations: { pt: "Seu simulado abre quando estiver pronto." },
      },
    ];

    const copies = [catalog("learn", messages), catalog("android", messages)];
    const { problems } = checkCatalogs(copies);

    expect(
      problems.map((problem) => problem.kind === "gendered-ready" && problem.text),
    ).toStrictEqual(
      copies.flatMap(() => [
        "Riprova quando sei pronta.",
        "Spróbuj, kiedy będziesz gotowy.",
        "Tente outro quando estiver pronto.",
        "Quando você estiver pronta: {next}",
        "Pronto para continuar: {next}",
        "Você está pronta?",
        "Scopri se sei preparato.",
        "Estude para você ficar preparade.",
      ]),
    );
  });

  it("passes when every copy reads the same, whatever its comment or argument names", () => {
    const catalogs = [
      catalog("learn", [
        {
          english: "{time} studied",
          translations: { de: "{time} gelernt", pt: "{time} estudados" },
        },
      ]),
      catalog("apple", [
        {
          comment: "The study time on Today",
          english: "{arg1} studied",
          translations: { de: "{arg1} gelernt", pt: "{arg1} estudados" },
        },
      ]),
    ];

    expect(summary(catalogs)).toStrictEqual([]);
  });

  it("reports each wording of a locale with the copies that use it, first by package order", () => {
    const catalogs = [
      catalog("android", [{ english: "Try again", translations: { pt: "Tente de novo" } }]),
      catalog("player", [{ english: "Try again", translations: { pt: "Tentar de novo" } }]),
      catalog("main", [{ english: "Try again", translations: { pt: "Tentar de novo" } }]),
    ];

    expect(summary(catalogs)).toStrictEqual([
      {
        kind: "wordings",
        locale: "pt",
        wordings: [
          ["Tentar de novo", ["main/main-0", "player/player-0"]],
          ["Tente de novo", ["android/android/android-0"]],
        ],
      },
    ]);
  });

  it("lets two senses of one English read differently once every copy names its sense", () => {
    const catalogs = [
      catalog("learn", [
        {
          comment: "[mission] The mission's name",
          english: "Practice",
          translations: { de: "Übung" },
        },
        { comment: "[action] A button", english: "Practice", translations: { de: "Üben" } },
      ]),
      catalog("android", [
        { comment: "[action] Starts practice", english: "Practice", translations: { de: "Üben" } },
      ]),
    ];

    expect(summary(catalogs)).toStrictEqual([]);
  });

  it("reads one sense per call site from the comment lines Apple joins", () => {
    const catalogs = [
      catalog("apple", [
        {
          comment: "[mission] On Today\n[mission] On the Plan",
          english: "Practice",
          id: "Practice",
        },
        { comment: "[mission] On Today\nA button", english: "Review", id: "Review" },
      ]),
    ];

    expect(summary(catalogs)).toStrictEqual([
      { address: "apple/apple/Review", kind: "two-senses" },
      { kind: "unmarked", unmarked: ["apple/apple/Review"] },
    ]);
  });

  it("asks every copy of an English with senses to name one", () => {
    const catalogs = [
      catalog("learn", [{ comment: "[mission] The mission's name", english: "Practice" }]),
      catalog("android", [{ english: "Practice" }]),
    ];

    expect(summary(catalogs)).toStrictEqual([
      { kind: "unmarked", unmarked: ["android/android/android-0"] },
    ]);
  });

  it("fails one web id that serves two senses, since the web shows one wording per id", () => {
    const catalogs = [
      catalog("main", [{ comment: "[mission] The name", english: "Practice", id: "KV-O0y" }]),
      catalog("learn", [{ comment: "[action] A button", english: "Practice", id: "KV-O0y" }]),
    ];

    expect(summary(catalogs)).toStrictEqual([{ address: "web/KV-O0y", kind: "two-senses" }]);
  });

  it("compares web copies on the exact plural branches their translators added", () => {
    const english = "{count, plural, one {Opens tomorrow} other {Opens in # days}}";

    const catalogs = [
      catalog("learn", [
        {
          english,
          translations: {
            pt: "{count, plural, =1 {Abre amanhã} one {Abre em # dia} other {Abre em # dias}}",
          },
        },
      ]),
      catalog("main", [
        {
          english,
          translations: { pt: "{count, plural, one {Abre em # dia} other {Abre em # dias}}" },
        },
      ]),
      catalog("android", [
        {
          english: "{opens, plural, one {Opens tomorrow} other {Opens in {arg1} days}}",
          kinds: { arg1: "d" },
          translations: {
            pt: "{opens, plural, one {Abre em {arg1} dia} other {Abre em {arg1} dias}}",
          },
        },
      ]),
    ];

    expect(summary(catalogs)).toMatchObject([{ kind: "wordings", locale: "pt" }]);
    expect(summary(catalogs.slice(1))).toStrictEqual([]);
  });

  it("compares a native string shown for one branch of a web plural with that branch", () => {
    const english = "{count, plural, one {Opens tomorrow} other {Opens in # days}}";

    const learn = catalog("learn", [
      {
        english,
        translations: {
          de: "{count, plural, one {Öffnet morgen} other {Öffnet in # Tagen}}",
          pt: "{count, plural, one {Abre amanhã} other {Abre em # dias}}",
        },
      },
    ]);

    const android = catalog("android", [
      {
        english: "Opens tomorrow",
        translations: { de: "Öffnet morgen", pt: "Abre no dia seguinte" },
      },
    ]);

    expect(summary([learn, android])).toStrictEqual([
      { address: "android/android/android-0", kind: "branch", locale: "pt" },
    ]);
  });
});
