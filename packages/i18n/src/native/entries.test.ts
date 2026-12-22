import { describe, expect, it } from "vitest";
import { type Catalog } from "../translations/groups.ts";
import { type NativeCatalog } from "./english.ts";
import { nativeEntries } from "./entries.ts";

type Message = Partial<Catalog["messages"][number]> & { english: string };

function catalog(packageName: Catalog["packageName"], messages: Message[]): Catalog {
  return {
    locales: ["fr"],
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

const ANDROID: NativeCatalog = {
  ...catalog("android", [
    { english: "{days, plural, one {{arg1} day} other {{arg1} days}} left", kinds: { arg1: "d" } },
  ]),
  content: "",
  packageName: "android",
};

const WEB_ENGLISH = "{count, plural, one {# day} other {# days}} left";

const WEB_FRENCH =
  "{count, plural, =1 {Dernier jour} one {# jour restant} other {# jours restants}}";

function entries({ before, web }: { before: Catalog[]; web: Catalog[] }) {
  const { messages, translations } = nativeEntries({
    before,
    english: [ANDROID],
    locales: ["fr"],
    web,
  });

  return messages.map(({ id, message }) => [message, translations.get("fr")?.get(id)]);
}

describe(nativeEntries, () => {
  it("keeps the wording, exact branches included, of a string the web drops and an app still shows", () => {
    const before = [catalog("learn", [{ english: WEB_ENGLISH, translations: { fr: WEB_FRENCH } }])];

    expect(entries({ before, web: [catalog("learn", [])] })).toStrictEqual([
      [WEB_ENGLISH, WEB_FRENCH],
    ]);
  });

  it("holds nothing the web still shows, in any of its packages", () => {
    const player = catalog("player", [{ english: WEB_ENGLISH, translations: { fr: WEB_FRENCH } }]);
    const learn = catalog("learn", player.messages);

    expect(entries({ before: [learn, player], web: [catalog("learn", []), player] })).toStrictEqual(
      [],
    );
  });

  it("keeps an app's wording until the web has the same one", () => {
    const native = catalog("native", [{ english: WEB_ENGLISH, translations: { fr: WEB_FRENCH } }]);
    const other = WEB_FRENCH.replace("restants", "encore");

    const before = (fr?: string) => [
      catalog("learn", [{ english: WEB_ENGLISH, translations: { fr } }]),
      native,
    ];

    expect(entries({ before: before(), web: before().slice(0, 1) })).toStrictEqual([
      [WEB_ENGLISH, WEB_FRENCH],
    ]);

    expect(entries({ before: before(other), web: before(other).slice(0, 1) })).toHaveLength(1);

    expect(
      entries({ before: before(WEB_FRENCH), web: before(WEB_FRENCH).slice(0, 1) }),
    ).toStrictEqual([]);
  });
});
