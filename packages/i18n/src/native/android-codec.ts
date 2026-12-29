import createAndroidXmlCodec from "@eloqnt/format-android-xml";
import { completeMessages } from "./android-arrays.ts";
import { completePluralCategories } from "./android-plurals.ts";
import { translationTemplate } from "./android-template.ts";

export type AndroidMessage = ReturnType<ReturnType<typeof createAndroidXmlCodec>["decode"]>[number];

const COMMENTED_RESOURCE =
  /<!--(?<comment>(?:(?!-->)[\s\S])*)-->\s*<(?:string|plurals|string-array)\b[^>]*?\bname\s*=\s*(?<quote>["'])(?<name>.+?)\k<quote>/gu;

/** The codec keeps a resource's comment for the XML but doesn't give it to translators. */
export function readAndroidEnglish(xml: string): AndroidMessage[] {
  const comments = new Map(
    [...xml.matchAll(COMMENTED_RESOURCE)].map(({ groups }) => [
      groups?.name,
      groups?.comment?.trim(),
    ]),
  );

  return createAndroidXmlCodec()
    .decode(xml)
    .map((message) => {
      const resource = Array.isArray(message.segments) ? String(message.segments[0]) : message.id;
      const comment = comments.get(resource);
      return comment ? { ...message, description: [comment] } : message;
    });
}

/** Android drops a tag it can't draw as it reads a string, so a headline's `<em>` and a link's `<rules>` are written as text, for the app to draw. */
function withTagsAsText(xml: string) {
  return xml.replaceAll(/<(?<tag>\/?(?:em|rules))>/gu, "&lt;$<tag>&gt;");
}

/** One locale's resources, laid out as the English file is; that file owns printf types, XLIFF and resource kinds. */
export function writeAndroidLocale({
  english,
  locale,
  translations,
}: {
  english: string;
  locale: string;
  translations: Map<string, string>;
}) {
  const codec = createAndroidXmlCodec();

  const sources = new Map(
    codec.decode(translationTemplate(english)).map((item) => [item.id, item]),
  );

  const messages = [...sources.values()].flatMap((source) => {
    const message = translations.get(source.id);
    return message === undefined ? [] : [{ ...source, message }];
  });

  const xml = codec.encode(completeMessages({ messages, sources }), {
    sourceMessagesById: sources,
  });

  return withTagsAsText(completePluralCategories({ locale, xml }));
}
