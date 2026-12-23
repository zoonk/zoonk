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

  return completePluralCategories({
    locale,
    xml: codec.encode(completeMessages({ messages, sources }), { sourceMessagesById: sources }),
  });
}
