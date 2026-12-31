import { describe, expect, it } from "vitest";
import { readAndroidEnglish, writeAndroidLocale } from "./android-codec.ts";

const ENGLISH = `<resources xmlns:xliff="urn:oasis:names:tc:xliff:document:1.2">
    <string name="brand" translatable="false">Zoonk</string>
    <!-- A row of cards. -->
    <string name="cards" formatted="false">Q &amp; A %s</string>
    <string name="headline">Go, &lt;em&gt;learn.&lt;/em&gt;</string>
    <string name="broken">It breaks &lt;rules&gt;our rules&lt;/rules&gt;.</string>
    <string name="greeting">Hello, <xliff:g id="name">%1$s</xliff:g>!</string>
    <plurals name="lessons">
        <item quantity="one">%1$d lesson</item>
        <item quantity="other">%1$d lessons</item>
    </plurals>
    <string-array name="levels">
        <item>Beginner</item>
        <item>Advanced</item>
    </string-array>
</resources>
`;

const SPANISH = {
  broken: "Incumple <rules>nuestras normas</rules>.",
  cards: "P y R %s",
  greeting: "¡Hola, {arg1}!",
  headline: "Ve, <em>aprende.</em>",
  lessons: "{lessons, plural, one {{arg1} lección} other {{arg1} lecciones}}",
  "levels.0": "Principiante",
  "levels.1": "Avanzado",
};

function write(translations: Record<string, string>) {
  return writeAndroidLocale({
    english: ENGLISH,
    locale: "es",
    translations: new Map(Object.entries(translations)),
  });
}

describe(writeAndroidLocale, () => {
  it("keeps the English file's formats, gives a plural each category and leaves fixed names out", () => {
    const xml = write(SPANISH);

    expect(xml).toContain('<string name="cards" formatted="false">P y R %s</string>');
    expect(xml).toContain('¡Hola, <xliff:g id="name">%1$s</xliff:g>!');
    expect(xml).toContain('<item quantity="many">%1$d lecciones</item>');
    expect(xml).toContain("Incumple &lt;rules&gt;nuestras normas&lt;/rules&gt;.");
    expect(xml).not.toContain("brand");
    expect(readAndroidEnglish(xml).map(({ id }) => id)).toHaveLength(7);
  });

  it("keeps a headline's colored half in the string Android reads", () => {
    expect(write(SPANISH)).toContain("Ve, &lt;em&gt;aprende.&lt;/em&gt;");
  });

  it("leaves a half-translated list in English, so no item takes another's place", () => {
    const xml = write({ ...SPANISH, "levels.0": "" });

    expect(xml).not.toContain("levels");
    expect(xml).toContain("¡Hola");
  });
});
