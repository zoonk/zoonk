package com.zoonk.android.ui.code

import androidx.compose.runtime.Immutable
import com.zoonk.android.feature.activities.code.CodeLanguages
import com.zoonk.android.feature.activities.code.SyntaxProfile
import com.zoonk.android.feature.activities.code.SyntaxString
import java.util.Collections
import java.util.WeakHashMap
import java.util.concurrent.ConcurrentHashMap

/** JavaScript's `\s`, for a character class. */
const val SPACE_CHARS = """\t\n\u000B\f\r \u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF"""

enum class CodeTokenKind { Builtin, Comment, Keyword, Number, Plain, String }

/** A `Word` match is looked up in the language's keywords and built-ins; the other kinds color what they match. */
internal enum class RuleKind { Comment, Keyword, Number, String, Word }

/** [match] returns where its match at an index ends, or null when there is none. */
internal class TokenRule(
    val kind: RuleKind,
    val match: (code: String, index: Int) -> Int?,
)

@Immutable
class CodeScanner internal constructor(
    internal val keywords: Set<String>,
    internal val builtins: Set<String>,
    internal val ignoreCase: Boolean,
    internal val rules: List<TokenRule>,
)

/** The scanner behaviors this tokenizer has; a profile requiring any other colors plain, since its token boundaries are unknown. */
private val KNOWN_REQUIREMENTS =
    setOf("attachedMarks", "cDirective", "css", "hyphenatedWords", "markup", "php", "plain", "singleQuotedChar")

private val PLAIN = CodeScanner(emptySet(), emptySet(), ignoreCase = false, rules = emptyList())

/**
 * A language we don't know, or a fence with none: only what reads the same in most languages. A comment needs its
 * marker at a word's start and a space after `#` or `--` (`#include`, `x--` and a URL's `//` stay plain), and a quote
 * right after a letter is an apostrophe, not a string.
 */
private val FALLBACK =
    CodeScanner(
        emptySet(),
        emptySet(),
        ignoreCase = false,
        rules =
            listOf(
                TokenRule(RuleKind.Comment, Scan::fallbackComment),
                TokenRule(RuleKind.String, Scan::fallbackString),
                TokenRule(RuleKind.Number, Scan::number),
                TokenRule(RuleKind.Word, Scan::word),
            ),
    )

private fun commentRule(
    profile: SyntaxProfile,
    required: Set<String>,
): TokenRule {
    val blockComments = profile.blockComments.sortedByDescending { it.open.length }

    return TokenRule(RuleKind.Comment) { code, index ->
        val block = blockComments.firstOrNull { code.startsWith(it.open, index) }

        if (block != null) {
            val close = code.indexOf(block.close, index + block.open.length)
            return@TokenRule if (close == -1) code.length else close + block.close.length
        }

        val line = profile.lineComments.firstOrNull { code.startsWith(it, index) }

        if (line == null || ("php" in required && line == "#" && code.getOrNull(index + 1) == '[')) {
            return@TokenRule null
        }

        if ("attachedMarks" in required && line == "#" && Scan.follows(code, index, HASH_ENDERS)) return@TokenRule null

        Scan.lineEnd(code, index)
    }
}

/** A quote after a value is an operator, like a transpose (`A'`); a `#` after one is part of it (`$#`, `${#name}`). */
private const val QUOTE_ENDERS = ")]."
private const val HASH_ENDERS = ")]{\$"

private class StringOpening(
    val form: SyntaxString,
    val text: String,
    val prefixed: Boolean,
) {
    fun opensAt(
        code: String,
        index: Int,
    ): Boolean =
        if (prefixed) {
            code.substring(index, minOf(index + text.length, code.length)).lowercase() == text
        } else {
            code.startsWith(text, index)
        }
}

private fun openings(form: SyntaxString): List<StringOpening> =
    listOf(StringOpening(form, form.open, prefixed = false)) +
        form.prefixes.orEmpty().map { prefix -> StringOpening(form, prefix.lowercase() + form.open, prefixed = true) }

/** Where a string that opened before [from] ends: after its close, or where it stops being one (a line's end, a lone backslash). */
private fun stringEnd(
    code: String,
    from: Int,
    form: SyntaxString,
): Int {
    if (form.multiline == true && form.escape == null) {
        val close = code.indexOf(form.close, from)
        return if (close == -1) code.length else close + form.close.length
    }

    var index = from

    while (index < code.length) {
        if (code.startsWith(form.close, index)) {
            val next = index + form.close.length
            if (form.escape != "double" || !code.startsWith(form.close, next)) return next
            index = next + form.close.length
        } else if (form.escape == "backslash" && code[index] == '\\') {
            val next = code.getOrNull(index + 1)
            if (next == null || Scan.isLineTerminator(next)) return index
            index += 1 + Scan.codePointLength(code, index + 1)
        } else if (form.multiline != true && code[index] == '\n') {
            return index
        } else {
            index += 1
        }
    }

    return minOf(index, code.length)
}

private fun stringRule(
    profile: SyntaxProfile,
    required: Set<String>,
): TokenRule {
    val openings = profile.strings.flatMap(::openings).sortedByDescending { it.text.length }

    return TokenRule(RuleKind.String) { code, index ->
        if ("markup" in required && code.getOrNull(index - 1) != '=') return@TokenRule null
        if ("attachedMarks" in required && code[index] == '\'' && Scan.follows(code, index, QUOTE_ENDERS)) return@TokenRule null
        if ("singleQuotedChar" in required && code[index] == '\'') return@TokenRule Scan.singleQuoted(code, index)

        val opening = openings.firstOrNull { it.opensAt(code, index) } ?: return@TokenRule null

        stringEnd(code, index + opening.text.length, opening.form)
    }
}

private fun compile(profile: SyntaxProfile): CodeScanner {
    val required = profile.requires.toSet()

    if ("plain" in required || required.any { it !in KNOWN_REQUIREMENTS }) return PLAIN

    val css = "css" in required
    val markup = "markup" in required
    val word: (String, Int) -> Int? = if ("hyphenatedWords" in required) Scan::hyphenatedWord else Scan::word

    val special =
        listOfNotNull(
            TokenRule(RuleKind.Keyword, Scan::cDirective).takeIf { "cDirective" in required },
            TokenRule(RuleKind.Keyword, Scan::phpTag).takeIf { "php" in required },
            TokenRule(RuleKind.Keyword, Scan::markupTag).takeIf { markup },
        )

    return CodeScanner(
        keywords = profile.keywords.toSet(),
        builtins = profile.builtins.toSet(),
        ignoreCase = profile.ignoreCase,
        rules =
            listOf(commentRule(profile, required)) +
                special +
                stringRule(profile, required) +
                listOfNotNull(
                    TokenRule(RuleKind.Keyword, Scan::cssAtRule).takeIf { css },
                    TokenRule(RuleKind.Number, if (css) Scan::cssNumber else Scan::number).takeIf { !markup },
                    TokenRule(RuleKind.Word, if (css) Scan::cssWord else word),
                ),
    )
}

class CodeSyntax private constructor(
    private val catalog: CodeLanguages,
) {
    private val scanners = ConcurrentHashMap<String, CodeScanner>()

    /** [language] is a step's id or a fence's name; one the catalog doesn't name gets the conservative fallback. */
    fun scanner(language: String?): CodeScanner {
        val entry = catalog.find(language) ?: return FALLBACK
        return scanners.getOrPut(entry.id) { compile(entry.syntax) }
    }

    companion object {
        private val byCatalog = Collections.synchronizedMap(WeakHashMap<CodeLanguages, CodeSyntax>())

        fun of(catalog: CodeLanguages): CodeSyntax = byCatalog.getOrPut(catalog) { CodeSyntax(catalog) }

        val Bundled: CodeSyntax get() = of(CodeLanguages.Bundled)
    }
}

/**
 * Main's scanner patterns, matched by hand over UTF-16 units as JavaScript reads them. Each returns where its match ends,
 * or null. No regular expression runs over the program: Android's ICU matcher copies its whole input for every match
 * at a new index, which made a long line take quadratic time and memory. Character classes follow JavaScript's `u`-flag
 * expressions: `\d` and `\w` are ASCII, `\p{L}` and `\p{N}` read whole code points, and `.` stops at a line terminator.
 */
internal object Scan {
    fun isLineTerminator(char: Char) = char == '\n' || char == '\r' || char == '\u2028' || char == '\u2029'

    /** JavaScript's `\s`. */
    fun isSpace(char: Char) =
        when (char) {
            in '\t'..'\r', ' ', '\u00A0', '\u1680', in '\u2000'..'\u200A' -> true
            '\u2028', '\u2029', '\u202F', '\u205F', '\u3000', '\uFEFF' -> true
            else -> false
        }

    private fun isDigit(char: Char) = char in '0'..'9'

    private fun isHexDigit(char: Char) = isDigit(char) || (char.code or 0x20).toChar() in 'a'..'f'

    private fun isAsciiLetter(char: Char) = (char.code or 0x20).toChar() in 'a'..'z'

    private fun isAsciiWord(char: Char) = isAsciiLetter(char) || isDigit(char) || char == '_'

    /** `[a-z]` under the `iu` flags, which also matches the long s and the Kelvin sign. */
    private fun isCaseFoldedAsciiLetter(char: Char) = isAsciiLetter(char) || char == '\u017F' || char == '\u212A'

    private fun isLetter(point: Int) = Character.isLetter(point)

    private fun isNumber(point: Int) =
        when (Character.getType(point).toByte()) {
            Character.DECIMAL_DIGIT_NUMBER, Character.LETTER_NUMBER, Character.OTHER_NUMBER -> true
            else -> false
        }

    /** The code point's length at [index]; a lone surrogate is one, as in JavaScript. */
    fun codePointLength(
        code: String,
        index: Int,
    ): Int = if (index < code.length) Character.charCount(code.codePointAt(index)) else 1

    fun lineEnd(
        code: String,
        from: Int,
    ): Int = code.indexOf('\n', from).takeIf { it != -1 } ?: code.length

    /** Whether the mark at [index] follows a letter, a digit, `_` or one of [enders]. */
    fun follows(
        code: String,
        index: Int,
        enders: String,
    ): Boolean {
        if (index == 0) return false
        val before = code.codePointBefore(index)
        return isLetter(before) || isNumber(before) || before == '_'.code || (before < 0x80 && before.toChar() in enders)
    }

    fun whileMatching(
        code: String,
        from: Int,
        test: (Char) -> Boolean,
    ): Int {
        var index = from
        while (index < code.length && test(code[index])) index++
        return index
    }

    private fun whilePoints(
        code: String,
        from: Int,
        test: (Int) -> Boolean,
    ): Int {
        var index = from
        while (index < code.length) {
            val point = code.codePointAt(index)
            if (!test(point)) break
            index += Character.charCount(point)
        }
        return index
    }

    private fun word(
        code: String,
        index: Int,
        first: (Int) -> Boolean,
        rest: (Int) -> Boolean,
    ): Int? {
        if (index >= code.length) return null
        val point = code.codePointAt(index)
        return if (first(point)) whilePoints(code, index + Character.charCount(point), rest) else null
    }

    /** `\s+` */
    fun space(
        code: String,
        index: Int,
    ): Int? = whileMatching(code, index, ::isSpace).takeIf { it > index }

    /** `'(?:\\.|[^'\\\n])'`: a quote opens a char only when it closes one character later, so `'a` stays a name. */
    fun singleQuoted(
        code: String,
        index: Int,
    ): Int? {
        var cursor = index + 1
        val char = code.getOrNull(cursor) ?: return null

        if (char == '\\') {
            val next = code.getOrNull(cursor + 1)
            if (next == null || isLineTerminator(next)) return null
            cursor += 1 + codePointLength(code, cursor + 1)
        } else if (char == '\'' || char == '\n') {
            return null
        } else {
            cursor += codePointLength(code, cursor)
        }

        return if (code.getOrNull(cursor) == '\'') cursor + 1 else null
    }

    /** `#[ \t]*[a-z]+` */
    fun cDirective(
        code: String,
        index: Int,
    ): Int? {
        if (code[index] != '#') return null
        val afterSpace = whileMatching(code, index + 1) { it == ' ' || it == '\t' }
        val end = whileMatching(code, afterSpace) { it in 'a'..'z' }
        return end.takeIf { it > afterSpace }
    }

    /** `<\?php|\?>` */
    fun phpTag(
        code: String,
        index: Int,
    ): Int? =
        when {
            code.startsWith("<?php", index) -> index + 5
            code.startsWith("?>", index) -> index + 2
            else -> null
        }

    /** `(?<=<\/?)[A-Za-z][\w:.-]*` */
    fun markupTag(
        code: String,
        index: Int,
    ): Int? {
        val before = code.getOrNull(index - 1)
        val opens = before == '<' || (before == '/' && code.getOrNull(index - 2) == '<')
        if (!opens || !isAsciiLetter(code[index])) return null
        return whileMatching(code, index + 1) { isAsciiWord(it) || it == ':' || it == '.' || it == '-' }
    }

    /** `@[\w-]+` */
    fun cssAtRule(
        code: String,
        index: Int,
    ): Int? {
        if (code[index] != '@') return null
        return whileMatching(code, index + 1) { isAsciiWord(it) || it == '-' }.takeIf { it > index + 1 }
    }

    /** `0x[\da-f]+|\d+(?:\.\d+)?(?:e[+-]?\d+)?`, ignoring case. */
    fun number(
        code: String,
        index: Int,
    ): Int? {
        if (code[index] == '0' && code.getOrNull(index + 1)?.let { (it.code or 0x20).toChar() } == 'x') {
            val end = whileMatching(code, index + 2, ::isHexDigit)
            if (end > index + 2) return end
        }

        var end = whileMatching(code, index, ::isDigit)
        if (end == index) return null

        if (code.getOrNull(end) == '.') {
            val fraction = whileMatching(code, end + 1, ::isDigit)
            if (fraction > end + 1) end = fraction
        }

        if (code.getOrNull(end)?.let { (it.code or 0x20).toChar() } == 'e') {
            var exponent = end + 1
            if (code.getOrNull(exponent) == '+' || code.getOrNull(exponent) == '-') exponent++
            val digits = whileMatching(code, exponent, ::isDigit)
            if (digits > exponent) end = digits
        }

        return end
    }

    /** `-?(?:\d+(?:\.\d+)?|\.\d+)(?:%|[a-z]+)?`, ignoring case. */
    fun cssNumber(
        code: String,
        index: Int,
    ): Int? {
        val start = if (code[index] == '-') index + 1 else index
        var end = whileMatching(code, start, ::isDigit)

        if (end > start) {
            if (code.getOrNull(end) == '.') {
                val fraction = whileMatching(code, end + 1, ::isDigit)
                if (fraction > end + 1) end = fraction
            }
        } else {
            if (code.getOrNull(start) != '.') return null
            end = whileMatching(code, start + 1, ::isDigit)
            if (end == start + 1) return null
        }

        if (code.getOrNull(end) == '%') return end + 1
        return whileMatching(code, end, ::isCaseFoldedAsciiLetter)
    }

    /** `[$\p{L}_][\p{L}\p{N}_$]*` */
    fun word(
        code: String,
        index: Int,
    ): Int? =
        word(
            code,
            index,
            first = { it == '$'.code || it == '_'.code || isLetter(it) },
            rest = { it == '$'.code || it == '_'.code || isLetter(it) || isNumber(it) },
        )

    /** `[\p{L}_-][\p{L}\p{N}_-]*` */
    fun cssWord(
        code: String,
        index: Int,
    ): Int? =
        word(
            code,
            index,
            first = { it == '-'.code || it == '_'.code || isLetter(it) },
            rest = { it == '-'.code || it == '_'.code || isLetter(it) || isNumber(it) },
        )

    /** `[\p{L}_][\p{L}\p{N}_]*(?:-[\p{L}\p{N}_]+)*` */
    fun hyphenatedWord(
        code: String,
        index: Int,
    ): Int? {
        val part = { point: Int -> point == '_'.code || isLetter(point) || isNumber(point) }
        var end = word(code, index, first = { it == '_'.code || isLetter(it) }, rest = part) ?: return null

        while (code.getOrNull(end) == '-') {
            val next = whilePoints(code, end + 1, part)
            if (next == end + 1) break
            end = next
        }

        return end
    }

    /** `(?<!:)\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|(?<!\S)(?:#|--)(?=[ \t])[^\n]*` */
    fun fallbackComment(
        code: String,
        index: Int,
    ): Int? {
        if (code.startsWith("//", index) && code.getOrNull(index - 1) != ':') return lineEnd(code, index)

        if (code.startsWith("/*", index)) {
            val close = code.indexOf("*/", index + 2)
            return if (close == -1) code.length else close + 2
        }

        if (index > 0 && !isSpace(code[index - 1])) return null

        val marker =
            when {
                code[index] == '#' -> 1
                code.startsWith("--", index) -> 2
                else -> return null
            }

        val after = code.getOrNull(index + marker)
        return if (after == ' ' || after == '\t') lineEnd(code, index) else null
    }

    /** `(?<![\p{L}\p{N}])(?:"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')`: only a closed string. */
    fun fallbackString(
        code: String,
        index: Int,
    ): Int? {
        val quote = code[index]
        if (quote != '"' && quote != '\'') return null

        if (index > 0) {
            val before = code.codePointBefore(index)
            if (isLetter(before) || isNumber(before)) return null
        }

        var cursor = index + 1

        while (cursor < code.length) {
            when (code[cursor]) {
                quote -> {
                    return cursor + 1
                }

                '\n' -> {
                    return null
                }

                '\\' -> {
                    val next = code.getOrNull(cursor + 1)
                    if (next == null || isLineTerminator(next)) return null
                    cursor += 1 + codePointLength(code, cursor + 1)
                }

                else -> {
                    cursor += 1
                }
            }
        }

        return null
    }
}
