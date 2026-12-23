import { isJsonObject } from "@zoonk/utils/json";
import { isWebUrl } from "@zoonk/utils/web-url";

/** A field that holds an address goes by one of these names, whoever adds the next one. */
const ADDRESS_FIELD = /(?:href|link|ur[il]|website)s?$/iu;

/**
 * An address behind words, after `](` or `]:`, that isn't a whole site's or a mailbox. A character
 * reference or an escape counts, since it can spell any scheme. A scheme needs something after it,
 * so code such as `run[key](std::move(x))` passes.
 */
const HIDDEN_ADDRESS =
  /\][(:][\s\p{Cc}>]*(?![\s\p{Cc}><]|mailto:|https?:\/\/[\p{L}\p{N}_.-]+(?::\d+)?(?:[\s/?#)]|[!"'*,;:]+(?:\s|$)|$))[\w+.\-\p{Cc}]*(?:\\?:(?!:)[^\s)]|&#?\w{1,31};)/iu;

/** The same as `[words](<address>)`, where neither a space nor a bracket ends it. */
const BRACKETED_ADDRESS =
  /\][(:][\s\p{Cc}>]*<[\s\p{Cc}]*(?![\s\p{Cc}]|mailto:|https?:\/\/[\p{L}\p{N}_.-]+(?::\d+)?(?:[/?#>\n]|$))[\w+.\-\p{Cc}]*(?:\\?:(?!:)|&#?\w{1,31};)/iu;

/** `<scheme:…>`. A name in code, such as `<std::string>` or `<dc:title>`, isn't an address. */
const ANGLE_ADDRESS =
  /<(?:https?:\/*[^\s<>/?#@]*@|(?:data|javascript|vbscript):|(?!https?:|mailto:)[a-z][\w+.-]*:(?!:|[a-z_][\w.-]*\/?>)[^\s<>]*>)/iu;

const HTML_ADDRESS =
  /<[^<\0]*\b(?:action|data|href|src|srcset)\s*=\s*(?:["']|(?=[^\s>"']))(?!mailto:|https?:\/\/[\p{L}\p{N}])/iu;

/**
 * `https://bank.example@elsewhere.example` passes one site off as another. The part before `@` stops
 * where another address starts, in any spelling that starts one, so no text is read twice.
 */
const NAME_BEFORE_SITE =
  /(?:https?(?:\\?:|&(?:#\w+|colon);)[/\\]*(?![/\\])|www\\?\.)(?:(?!https?(?:\\?:|&(?:#\w+|colon);)|www\\?\.)[^\s/?#@<>")&]|&(?!#|commat;))*(?:@|&(?:#|commat;))/iu;

const UNSAFE = [
  HIDDEN_ADDRESS,
  BRACKETED_ADDRESS,
  ANGLE_ADDRESS,
  HTML_ADDRESS,
  NAME_BEFORE_SITE,
] as const;

/** A page's own path leads nowhere from a lesson. In code it teaches Markdown. */
const PATH = /\]\([\s>]*(?:<\s*)?(?:[/\\#?]|www\.)/iu;

/** No address reads on past it, and no text holds it, since the database refuses a NUL. */
const BETWEEN_TEXTS = '\n"\0';

/** Far past anything people read, and short enough that one run of the same character stays quick. */
const MAX_TEXT = 1_000_000;

type Read = { badField: string | null; hasPath: boolean; isTooLong: boolean; texts: string[] };

function readTexts(value: unknown, field: string, read: Read): void {
  if (typeof value === "string") {
    if (ADDRESS_FIELD.test(field) && !isWebUrl(value.trim())) {
      read.badField ??= field;
    }

    read.isTooLong ||= value.length > MAX_TEXT;

    read.hasPath ||=
      !read.isTooLong && value.includes("](") && !value.includes("`") && PATH.test(value);

    read.texts.push(value);
  } else if (Array.isArray(value)) {
    for (const entry of value) {
      readTexts(entry, field, read);
    }
  } else if (isJsonObject(value)) {
    for (const [key, entry] of Object.entries(value)) {
      readTexts(entry, key, read);
    }
  }
}

/**
 * Refuses an address that isn't a plain web page, in a field that holds one or behind a link in any
 * text, since people click what a company or its AI writes. It reads the whole change before its
 * handler does, so a new field is covered without doing anything.
 *
 * It goes through the text once instead of parsing it: a Markdown parser's time grows with the
 * square of how deep a text nests, and a change holds as much text as a request does. So an unsafe
 * link written as an example, in code, is refused like any other.
 */
export function companyLinkProblem(value: unknown): string | null {
  const read: Read = { badField: null, hasPath: false, isTooLong: false, texts: [] };
  readTexts(value, "", read);

  if (read.badField !== null) {
    return `${read.badField} must be a web address that starts with https://.`;
  }

  if (read.isTooLong) {
    return "A text in this change is too long.";
  }

  const text = read.texts.join(BETWEEN_TEXTS);

  return read.hasPath || UNSAFE.some((address) => address.test(text))
    ? "Links go only to web pages (https://)."
    : null;
}
