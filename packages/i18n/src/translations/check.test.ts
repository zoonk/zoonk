import { describe, expect, it } from "vitest";
import { checkCatalogs } from "./check.ts";
import { type Catalog, addressOf } from "./groups.ts";

function catalog(
  packageName: Catalog["packageName"],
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

    return { address: problem.address, kind: problem.kind };
  });
}

describe(checkCatalogs, () => {
  it("flags English prose in a single catalog while preserving code, names and ICU quotes", () => {
    const catalogs = [
      catalog("learn", [
        { english: "{n, plural, one {You've got one} other {You've got #}}" },
        { english: "Use `don't` and <code>it's</code> with O'Neill and '{name}'." },
        { english: "You’ve got it.", translations: { pt: "d'água" } },
        { english: "DON'T GIVE UP" },
        { english: "The 1990's" },
        { english: "Use '{'items'}' as the label" },
      ]),
      catalog("apple", [{ english: "{arg1}'s Energy" }]),
      catalog("android", [
        { english: "The learners' plans" },
        { english: "{p, plural, one {{arg1} learner’s} other {{arg1} learners''}}" },
      ]),
    ];

    expect(summary(catalogs)).toStrictEqual([
      { address: "learn/learn-0", kind: "apostrophe" },
      { address: "learn/learn-3", kind: "apostrophe" },
      { address: "learn/learn-4", kind: "apostrophe" },
      { address: "apple/apple/apple-0", kind: "apostrophe" },
      { address: "android/android/android-0", kind: "apostrophe" },
      { address: "android/android/android-1", kind: "apostrophe" },
    ]);
  });

  it("flags gendered invitations even when copies agree, without flagging a ready object", () => {
    const messages = [
      {
        english: "Try another one when you’re ready.",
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
      { english: "See if you’re ready.", translations: { it: "Scopri se sei preparato." } },
      { english: "When you’re ready", translations: { pt: "Quando quiser" } },
      { english: "Study to be ready.", translations: { pt: "Estude para você ficar preparade." } },
      {
        english: "When you’re ready, your plan is ready too.",
        translations: { pt: "Quando quiser, seu plano está pronto também." },
      },
      {
        english: "Your mock opens when it’s ready.",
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

  it("lets a school's app say “you” to adults its own way in German, and in Portuguese only as everyone does", () => {
    const [main, schools] = [
      { de: "Versuch es noch einmal.", pt: "Tente de novo." },
      { de: "Versuchen Sie es noch einmal.", pt: "Tenta de novo." },
    ];

    expect(
      summary([
        catalog("main", [{ english: "Try again.", translations: main }]),
        catalog("schools", [{ english: "Try again.", translations: schools }]),
      ]),
    ).toMatchObject([{ kind: "wordings", locale: "pt" }]);
  });

  it("lets a school's app and a company's differ in words no other app says", () => {
    const away = (pt: string) => [{ english: "Away", translations: { pt } }];
    const both = [catalog("schools", away("Faltou")), catalog("teams", away("Ausente"))];

    expect(summary(both)).toStrictEqual([]);

    expect(summary([...both, catalog("learn", away("Ausente"))])).toMatchObject([
      { kind: "wordings", locale: "pt" },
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

  it("catches breakable translations even without a second copy and keeps message syntax intact", () => {
    const translations = {
      de: "Bei 75 % und {value}%%, nicht 10 %1$s oder `5 % 2`. 10 %.",
      fr: "{n, plural, one {# %} other {100 % et 95\u202F%}} : « {name} » ? `a ? b : c`",
      pl: "{n, select, w {W domu i w <b>szkole</b>} other {Z {name} a o # i U nas}}",
      pt: "75 % a seguir",
    };

    const controls = {
      de: "Erst 75\u00A0%, dann 80\u202F%. <code>50 % 3</code> ID42 %, 5 %-3d, 1 %.2f, 4 %@",
      pl: "Plan PDF-a i\u00A0twoje słowa, Żywi ludzie. foo_w bar \u2014 `a i b` <code>w x</code>.",
    };

    const { problems } = checkCatalogs([
      catalog("learn", [
        { english: "Score", translations },
        { english: "Example", translations: controls },
      ]),
    ]);

    expect(
      problems.map((problem) => problem.kind === "spacing" && problem.translation),
    ).toStrictEqual([
      "Bei 75\u00A0% und {value}\u00A0%%, nicht 10 %1$s oder `5 % 2`. 10\u00A0%.",
      "{n, plural, one {#\u00A0%} other {100\u00A0% et 95\u202F%}}\u00A0: «\u00A0{name}\u00A0»\u00A0? `a ? b : c`",
      "{n, select, w {W\u00A0domu i\u00A0w\u00A0<b>szkole</b>} other {Z\u00A0{name} a\u00A0o\u00A0# i\u00A0U\u00A0nas}}",
    ]);
  });
});
