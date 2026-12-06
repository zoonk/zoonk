import { defineCodec } from "@eloqnt/cli";
import createAndroidXmlCodec from "@eloqnt/format-android-xml";
import { completeMessages } from "./complete-messages.mts";
import {
  addFingerprints,
  fingerprint,
  readFingerprints,
  stripFingerprints,
} from "./fingerprints.mts";
import { completePluralCategories } from "./plural-categories.mts";
import { translationTemplate } from "./translation-template.mts";

function decodeXml(content: string) {
  return createAndroidXmlCodec().decode(content);
}

const COMMENTED_RESOURCE =
  /<!--(?<comment>(?:(?!-->)[\s\S])*)-->\s*<(?:string|plurals|string-array)\b[^>]*?\bname\s*=\s*(?<quote>["'])(?<name>.+?)\k<quote>/gu;

/** The Android codec keeps a resource's comment for the XML but doesn't give it to translators. */
function withTranslatorComments(xml: string, messages: ReturnType<typeof decodeXml>) {
  const comments = new Map(
    [...xml.matchAll(COMMENTED_RESOURCE)].map(({ groups }) => [
      groups?.name,
      groups?.comment?.trim(),
    ]),
  );

  return messages.map((message) => {
    const resource = Array.isArray(message.segments) ? String(message.segments[0]) : message.id;
    const comment = comments.get(resource);
    return comment ? { ...message, description: [comment] } : message;
  });
}

function reportToStderr(report: string) {
  process.stderr.write(`${report}\n`);
}

/**
 * Decodes stale translations as missing, so Eloqnt's lint and translate commands handle them.
 * `readSources` returns every catalog's source XML because Eloqnt doesn't tell a codec which file it reads.
 */
export function createTrackedAndroidXmlCodec({
  readSources,
  reportUnwritable = reportToStderr,
  sourceLocale = "en",
}: {
  readSources: () => string[];
  reportUnwritable?: (report: string) => void;
  sourceLocale?: string;
}) {
  const decodedSources = new Map<string, ReturnType<typeof decodeXml>[]>();

  /** Every catalog decodes against all sources, so decoding them again per file made a full read take half a minute. */
  function sourceCatalogs() {
    const xml = readSources();
    const key = xml.join("\u0000");

    if (!decodedSources.has(key)) {
      decodedSources.clear();

      decodedSources.set(
        key,
        xml.map((source) => decodeXml(source)),
      );
    }

    return { catalogs: decodedSources.get(key) ?? [], xml };
  }

  return defineCodec(() => ({
    decode(content, { locale }) {
      const messages = decodeXml(stripFingerprints(content));

      if (locale === sourceLocale) {
        return withTranslatorComments(content, messages);
      }

      const fingerprints = readFingerprints(content);

      const sources = new Map(
        sourceCatalogs().catalogs.flatMap((catalog) =>
          catalog.map((message) => [message.id, message] as const),
        ),
      );

      function markStale(target: (typeof messages)[number]) {
        const source = sources.get(target.id);

        if (!source || fingerprints[target.id] === fingerprint({ locale, source, target })) {
          return target;
        }

        return { ...target, message: "" };
      }

      return messages.map((message) => markStale(message));
    },
    encode(messages, { locale, sourceMessagesById }) {
      // The catalog's source XML owns printf types, XLIFF metadata, resource kinds, and comments.
      const codec = createAndroidXmlCodec();
      const [sourceId] = sourceMessagesById.keys();

      const { xml: sourceFiles, catalogs } = sourceCatalogs();

      const sourceXml =
        sourceFiles[catalogs.findIndex((catalog) => catalog.some(({ id }) => id === sourceId))] ??
        "<resources />";

      codec.decode(locale === sourceLocale ? sourceXml : translationTemplate(sourceXml));
      const complete = completeMessages({ messages, sources: sourceMessagesById });

      if (locale === sourceLocale) {
        return codec.encode(complete, { sourceMessagesById });
      }

      /**
       * A translation Android can't write, such as a plural with an exact match (`=1`), stays
       * missing, so it doesn't stop the catalog's other translations and the next run retries it.
       */
      function isWritable(message: (typeof messages)[number]) {
        try {
          codec.encode([message], { sourceMessagesById });
          return true;
        } catch (error) {
          reportUnwritable(
            `Left "${message.id}" untranslated in ${locale}: ${error instanceof Error ? error.message : String(error)}`,
          );

          return false;
        }
      }

      function encodeWritable() {
        try {
          return codec.encode(complete, { sourceMessagesById });
        } catch {
          const writable = completeMessages({
            messages: complete.filter((message) => isWritable(message)),
            sources: sourceMessagesById,
          });

          return codec.encode(writable, { sourceMessagesById });
        }
      }

      const xml = completePluralCategories({ locale, xml: encodeWritable() });

      function fingerprintEntry(target: (typeof messages)[number]): [string, string][] {
        const source = sourceMessagesById.get(target.id);
        return source ? [[target.id, fingerprint({ locale, source, target })]] : [];
      }

      const fingerprints = Object.fromEntries(
        decodeXml(xml).flatMap((target) => fingerprintEntry(target)),
      );

      return addFingerprints({ fingerprints, xml });
    },
  }))();
}
