import { describe, expect, it } from "vitest";
import { comparable, shapeOf } from "./messages.ts";
import { rewrite } from "./rewrite.ts";

function shape(english: string) {
  return shapeOf({ english })!;
}

describe(shapeOf, () => {
  it("gives web, Android, and Apple copies of the same English one key", () => {
    const web = shape("Hi {name}, you have {count} lessons left");
    const native = shape("Hi {arg1}, you have {arg2} lessons left");

    expect(web.key).toBe(native.key);
    expect(web.names).toStrictEqual(["name", "count"]);
    expect(native.names).toStrictEqual(["arg1", "arg2"]);
  });

  it("tells arguments apart by format and by which one repeats", () => {
    expect(shape("{count} left").key).toBe(shape("{count, number} left").key);
    expect(shape("{count} left").key).not.toBe(shape("{count, number, percent} left").key);
    expect(shape("{a} and {a}").key).not.toBe(shape("{a} and {b}").key);
  });

  it("folds no-break spaces and reads tags as text", () => {
    expect(shape("Saved · back soon").key).toBe(shape("Saved · back soon").key);
    expect(shape("<link>Read {name}</link>").key).toBe(shape("<link>Read {arg1}</link>").key);
  });

  it("matches a web plural's # with the argument a native plural shows as its count", () => {
    const web = shape("{count, plural, one {# lesson} other {# lessons}}");
    const native = shape("{lessons_left, plural, one {{arg1} lesson} other {{arg1} lessons}}");

    expect(native.key).toBe(web.key);
    expect(native.names).toStrictEqual(["arg1"]);
    expect(web.names).toStrictEqual(["#0"]);
  });

  it("matches a native plural that shows two numbers, whichever one is the web's #", () => {
    const android = shape("{n, plural, one {{arg1} of {arg2} tap} other {{arg1} of {arg2} taps}}");

    expect(shape("{hits} of {total, plural, one {# tap} other {# taps}}").key).toBe(android.key);

    expect(shape("{hits, plural, one {# of {total} tap} other {# of {total} taps}}").key).toBe(
      android.key,
    );

    expect(shape("{n, plural, one {{b} of {b} tap} other {{b} of {b} taps}}").key).not.toBe(
      android.key,
    );
  });

  it("tells a web plural's # from a line it names", () => {
    const web = shape("{count, plural, one {Edit line {lines}} other {Edit lines {lines}}}");
    const android = shape("{edit, plural, one {Edit line {arg1}} other {Edit lines {arg1}}}");

    expect(android.key).toBe(web.key);
    expect(web.names).toStrictEqual(["lines"]);
  });

  it("ignores an English exact branch that reads like its category", () => {
    const web = shape("{count, plural, =0 {# lessons} one {# lesson} other {# lessons}}");
    const native = shape("{n, plural, one {{arg1} lesson} other {{arg1} lessons}}");

    expect(web.key).toBe(native.key);
  });

  it("leaves ICU quotes and broken ICU out", () => {
    expect(shapeOf({ english: "Use '{braces}' freely" })).toBeUndefined();
    expect(shapeOf({ english: "Broken {name" })).toBeUndefined();
  });
});

describe(comparable, () => {
  it("reads two copies' translations alike when only their argument names differ", () => {
    const web = shape("{time} studied");
    const apple = shape("{arg1} studied");

    expect(comparable({ locale: "ja", shape: web, translation: "{time}学習済み" })).toBe(
      comparable({ locale: "ja", shape: apple, translation: "{arg1}学習済み" }),
    );
  });

  it("reads a plural by the categories the locale uses, falling back to other", () => {
    const web = shape("{count, plural, one {# lesson} other {# lessons}}");

    const android = shape("{n, plural, one {{arg1} lesson} other {{arg1} lessons}}");

    expect(
      comparable({
        locale: "pt",
        shape: web,
        translation: "{count, plural, one {# aula} other {# aulas}}",
      }),
    ).toBe(
      comparable({
        locale: "pt",
        shape: android,
        translation: "{n, plural, one {{arg1} aula} many {{arg1} aulas} other {{arg1} aulas}}",
      }),
    );
  });

  it("tells apart an exact branch the translator added", () => {
    const english = shape("{count, plural, one {Opens tomorrow} other {Opens in # days}}");
    const plain = "{count, plural, one {Ouvre dans # jour} other {Ouvre dans # jours}}";
    const added = plain.replace("one", "=1 {Ouvre demain} one");

    expect(comparable({ locale: "fr", shape: english, translation: added })).not.toBe(
      comparable({ locale: "fr", shape: english, translation: plain }),
    );
  });

  it("compares a select by its own keys", () => {
    const english = shape("{belt, select, white {White belt} yellow {Yellow belt} other {Belt}}");

    expect(
      comparable({
        locale: "pt",
        shape: english,
        translation: "{belt, select, white {Faixa branca} yellow {Faixa amarela} other {Faixa}}",
      }),
    ).not.toBe(
      comparable({
        locale: "pt",
        shape: english,
        translation: "{belt, select, white {Faixa branca} yellow {Faixa dourada} other {Faixa}}",
      }),
    );
  });
});

describe(rewrite, () => {
  it("renames arguments by their position in each English and keeps the text byte for byte", () => {
    expect(
      rewrite({
        from: shape("Hi {arg1}, {arg2} lessons left"),
        to: shape("Hi {name}, {count} lessons left"),
        translation: "{arg2} lições restantes, {arg1}",
      }),
    ).toBe("{count} lições restantes, {name}");

    expect(
      rewrite({
        from: shape("Time: {total, number}"),
        to: shape("Time: {arg1, number}"),
        translation: "l'heure : { total, number }",
      }),
    ).toBe("l'heure : { arg1, number }");
  });

  it("moves a plural's count between # and the argument a native copy shows", () => {
    const web = shape("{count, plural, one {# lesson} other {# lessons}}");

    const android = shape("{lessons_left, plural, one {{arg1} lesson} other {{arg1} lessons}}");

    expect(
      rewrite({
        from: web,
        to: android,
        translation: "{count, plural, one {# aula} other {# aulas}}",
      }),
    ).toBe("{lessons_left, plural, one {{arg1} aula} other {{arg1} aulas}}");

    expect(
      rewrite({
        from: android,
        to: web,
        translation: "{lessons_left, plural, one {{arg1} aula} other {{arg1} aulas}}",
      }),
    ).toBe("{count, plural, one {# aula} other {# aulas}}");
  });

  it("writes each copy's number arguments in the form its own English uses", () => {
    expect(
      rewrite({
        from: shape("{done, number} of {total, number} done"),
        to: shape("{arg1} of {arg2} done"),
        translation: "{done, number} de {total, number} feitos",
      }),
    ).toBe("{arg1} de {arg2} feitos");

    expect(
      rewrite({
        from: shape("{arg1} of {arg2} done"),
        to: shape("{done, number} of {total, number} done"),
        translation: "{arg1} de {arg2} feitos",
      }),
    ).toBe("{done, number} de {total, number} feitos");
  });

  it("drops exact plural branches for a catalog that can't store them", () => {
    const english = shape("{count, plural, one {Opens tomorrow} other {Opens in # days}}");

    expect(
      rewrite({
        from: english,
        storesExact: false,
        to: english,
        translation:
          "{count, plural, =1 {Ouvre demain} one {Ouvre dans # jour} other {Ouvre dans # jours}}",
      }),
    ).toBe("{count, plural, one {Ouvre dans # jour} other {Ouvre dans # jours}}");
  });

  it("reads a web tag's words as if the tag weren't there", () => {
    const web = shape("Weights from <link>{publisher}</link>.");
    const android = shape("Weights from {arg1}.");

    expect(web.key).toBe(android.key);

    expect(
      comparable({ locale: "pt", shape: web, translation: "Pesos de <link>{publisher}</link>." }),
    ).toBe(comparable({ locale: "pt", shape: android, translation: "Pesos de {arg1}." }));
  });

  it("drops tags for a native copy and puts back a tag that wraps one argument", () => {
    const web = shape("Weights from <link>{publisher}</link>.");
    const android = shape("Weights from {arg1}.");

    expect(
      rewrite({ from: web, to: android, translation: "Pesos de <link>{publisher}</link>." }),
    ).toBe("Pesos de {arg1}.");

    expect(rewrite({ from: android, to: web, translation: "Pesos de {arg1}." })).toBe(
      "Pesos de <link>{publisher}</link>.",
    );

    const words = shape("<big>{day}</big><small> best day</small>");
    const native = shape("{arg1} best day");

    expect(rewrite({ from: native, to: words, translation: "{arg1} melhor dia" })).toBeUndefined();
  });

  it("gives each copy its own tag around the same words", () => {
    const web = shape("<link>Create an account</link> to send your material.");
    const apple = shape("<strong>Create an account</strong> to send your material.");
    const translation = "Para enviar seu material, <link>crie uma conta</link>.";

    expect(rewrite({ from: web, to: apple, translation })).toBe(
      "Para enviar seu material, <strong>crie uma conta</strong>.",
    );
  });

  it("puts back two tags of one name, each around its own number", () => {
    expect(
      rewrite({
        from: shape("{correct} of {total} right"),
        to: shape("<strong>{arg1}</strong> of <strong>{arg2}</strong> right"),
        translation: "Acertou {correct} de {total}",
      }),
    ).toBe("Acertou <strong>{arg1}</strong> de <strong>{arg2}</strong>");
  });

  it("leaves a count shown outside its plural to the copy that can write it", () => {
    const native = shape("{n, plural, one {{arg1} left} other {{arg1} left}}");
    const web = shape("{count, plural, one {# left} other {# left}}");

    const translation = "{arg1} {n, plural, one {restante} other {restantes}}";

    expect(rewrite({ from: native, to: web, translation })).toBeUndefined();
  });

  it("puts a tag back in every plural branch that wraps the count", () => {
    const web = shape(
      "{correct, plural, one {<number>#</number> right} other {<number>#</number> right}}",
    );

    const android = shape("{net_right, plural, one {{arg1} right} other {{arg1} right}}");

    expect(
      rewrite({
        from: android,
        to: web,
        translation: "{net_right, plural, one {{arg1} correcta} other {{arg1} correctas}}",
      }),
    ).toBe(
      "{correct, plural, one {<number>#</number> correcta} other {<number>#</number> correctas}}",
    );
  });

  it("gives a native plural the =1 wording for one when it shows an argument", () => {
    const web = shape("{count, plural, one {Edit line {lines}} other {Edit lines {lines}}}");

    const android = shape("{edit, plural, one {Edit line {arg1}} other {Edit lines {arg1}}}");

    const translation =
      "{count, plural, =1 {Edite a linha {lines}} other {Edite as linhas {lines}}}";

    const rewritten = rewrite({
      from: web,
      locale: "pt",
      storesExact: false,
      to: android,
      translation,
    });

    expect(rewritten).toBe(
      "{edit, plural, one {Edite a linha {arg1}} other {Edite as linhas {arg1}}}",
    );
  });

  it("gives a native plural the =1 wording for one when the translation writes no one branch", () => {
    const web = shape(
      "{count, plural, one {Focus on this subject} other {Focus on these # subjects}}",
    );

    const android = shape(
      "{count, plural, one {Focus on this subject} other {Focus on these {arg1} subjects}}",
    );

    const translation = "{count, plural, =1 {Foque nesta matéria} other {Foque nestas # matérias}}";

    const rewritten = rewrite({
      from: web,
      locale: "pt",
      storesExact: false,
      to: android,
      translation,
    });

    expect(rewritten).toBe(
      "{count, plural, one {Foque nesta matéria} other {Foque nestas {arg1} matérias}}",
    );
  });

  it("matches each plural by its argument when a translation reorders them", () => {
    const from = shape(
      "Get {count, plural, one {# right} other {# right}} before {misses, plural, one {# miss} other {# misses}}",
    );

    const to = shape(
      "Get {wins, plural, one {# right} other {# right}} before {losses, plural, one {# miss} other {# misses}}",
    );

    const translation =
      "Avant {misses, plural, one {# erreur} other {# erreurs}}, obtiens {count, plural, one {# bonne réponse} other {# bonnes réponses}}";

    const rewritten = rewrite({ from, to, translation });

    expect(rewritten).toBe(
      "Avant {losses, plural, one {# erreur} other {# erreurs}}, obtiens {wins, plural, one {# bonne réponse} other {# bonnes réponses}}",
    );

    expect(comparable({ locale: "fr", shape: from, translation })).toBe(
      comparable({ locale: "fr", shape: to, translation: rewritten ?? "" }),
    );
  });

  it("keeps a native plural right at the number a dropped exact branch stood for", () => {
    const web = shape("{count, plural, one {It came up once.} other {It came up # times.}}");

    const android = shape(
      "{seen, plural, one {It came up once.} other {It came up {arg1} times.}}",
    );

    expect(
      rewrite({
        from: web,
        locale: "fr",
        storesExact: false,
        to: android,
        translation:
          "{count, plural, =1 {C’est apparu une fois.} one {Ça n’est pas apparu.} other {C’est apparu # fois.}}",
      }),
    ).toBe("{seen, plural, one {C’est apparu {arg1} fois.} other {C’est apparu {arg1} fois.}}");
  });

  it("gives a web catalog back the exact branches its English writes, as the locale reads that number", () => {
    const english = shape("{count, plural, =0 {# lessons} one {# lesson} other {# lessons}}");
    const native = shape("{n, plural, one {{arg1} lesson} other {{arg1} lessons}}");

    expect(
      rewrite({
        from: native,
        locale: "fr",
        to: english,
        translation: "{n, plural, one {{arg1} leçon} other {{arg1} leçons}}",
      }),
    ).toBe("{count, plural, =0 {# leçon} one {# leçon} other {# leçons}}");
  });

  it("gives up when the translation's arguments aren't its English's", () => {
    const from = shape("Your score is {count}");
    const to = shape("Your score is {arg1}");

    expect(rewrite({ from, to, translation: "Ton score est {nombre}" })).toBeUndefined();
    expect(rewrite({ from, to, translation: "Score : '{count}'" })).toBeUndefined();
  });
});
