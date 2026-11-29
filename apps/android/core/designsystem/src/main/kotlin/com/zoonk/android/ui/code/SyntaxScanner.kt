package com.zoonk.android.ui.code

import androidx.compose.runtime.Immutable
import com.zoonk.android.feature.activities.code.CodeLanguages
import com.zoonk.android.feature.activities.code.SyntaxProfile
import com.zoonk.android.feature.activities.code.SyntaxString
import java.util.Collections
import java.util.WeakHashMap
import java.util.concurrent.ConcurrentHashMap

// Main's `syntax-scanner.ts`, with JavaScript's meaning spelled out: `\s`, `\S`, `\d`, `\w`, `.` and `$` differ
// between JavaScript, the JVM and Android's ICU engine.
const val SPACE_CHARS = """\t\n\u000B\f\r \u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF"""
private const val ANY_BUT_LINE_END = """[^\n\r\u2028\u2029]"""
private const val END = """\z"""

enum class CodeTokenKind { Builtin, Comment, Keyword, Number, Plain, String }

/** A `Word` match is looked up in the language's keywords and built-ins; the other kinds color what they match. */
internal enum class RuleKind { Comment, Keyword, Number, String, Word }

internal class TokenRule(
    val kind: RuleKind,
    val match: (code: String, index: Int) -> String?,
)

/** How one language's code splits into colored tokens, compiled from its syntax profile. */
@Immutable
class CodeScanner internal constructor(
    internal val keywords: Set<String>,
    internal val builtins: Set<String>,
    internal val ignoreCase: Boolean,
    internal val rules: List<TokenRule>,
)

private fun sticky(
    pattern: String,
    ignoreCase: Boolean = false,
): (String, Int) -> String? {
    val regex = if (ignoreCase) Regex(pattern, RegexOption.IGNORE_CASE) else Regex(pattern)
    return { code, index -> regex.matchAt(code, index)?.value }
}

private val NUMBER = sticky("""(?:0x[0-9a-f]+|[0-9]+(?:\.[0-9]+)?(?:e[+-]?[0-9]+)?)""", ignoreCase = true)
private val WORD = sticky("""[${'$'}\p{L}_][\p{L}\p{N}_${'$'}]*""")
private val CSS_NUMBER = sticky("""-?(?:[0-9]+(?:\.[0-9]+)?|\.[0-9]+)(?:%|[a-z]+)?""", ignoreCase = true)
private val CSS_WORD = sticky("""[\p{L}_-][\p{L}\p{N}_-]*""")
private val HYPHENATED_WORD = sticky("""[\p{L}_][\p{L}\p{N}_]*(?:-[\p{L}\p{N}_]+)*""")
private val MARKUP_TAG_NAME = sticky("""[A-Za-z][A-Za-z0-9_:.-]*""")
private val SINGLE_QUOTED_CHAR = sticky("""'(?:\\$ANY_BUT_LINE_END|[^'\\\n])'""")
private val C_DIRECTIVE = sticky("""#[ \t]*[a-z]+""")
private val PHP_TAG = sticky("""<\?php|\?>""")
private val AT_RULE = sticky("""@[A-Za-z0-9_-]+""")
private const val MAX_SINGLE_CODE_UNIT = 65_535

private fun isLineTerminator(char: Char) = char == '\n' || char == '\r' || char == '\u2028' || char == '\u2029'

/** A markup tag's name comes right after `<` or `</`. */
private fun markupTag(
    code: String,
    index: Int,
): String? {
    val before = code.getOrNull(index - 1)
    val opens = before == '<' || (before == '/' && code.getOrNull(index - 2) == '<')
    return if (opens) MARKUP_TAG_NAME(code, index) else null
}

/** The scanner behaviors this tokenizer has; a profile requiring any other colors plain, since its token boundaries are unknown. */
private val KNOWN_REQUIREMENTS = setOf("cDirective", "css", "hyphenatedWords", "markup", "php", "plain", "singleQuotedChar")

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
                TokenRule(
                    RuleKind.Comment,
                    sticky("""(?<!:)//[^\n]*|/\*[\s\S]*?(?:\*/|$END)|(?<![^$SPACE_CHARS])(?:#|--)(?=[ \t])[^\n]*"""),
                ),
                TokenRule(
                    RuleKind.String,
                    sticky("""(?<![\p{L}\p{N}])(?:"(?:\\$ANY_BUT_LINE_END|[^"\\\n])*"|'(?:\\$ANY_BUT_LINE_END|[^'\\\n])*')"""),
                ),
                TokenRule(RuleKind.Number, NUMBER),
                TokenRule(RuleKind.Word, WORD),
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
            return@TokenRule code.substring(index, if (close == -1) code.length else close + block.close.length)
        }

        val line = profile.lineComments.firstOrNull { code.startsWith(it, index) }

        if (line == null || ("php" in required && line == "#" && code.getOrNull(index + 1) == '[')) {
            return@TokenRule null
        }

        val newline = code.indexOf('\n', index)
        code.substring(index, if (newline == -1) code.length else newline)
    }
}

private class StringOpening(
    val form: SyntaxString,
    val text: String,
    val prefixed: Boolean,
) {
    /** A prefix reads in any case (`F"`, `r'`), as main lowercases what it compares. */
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

private fun escapedCharacterLength(
    code: String,
    index: Int,
): Int = if (index < code.length && code.codePointAt(index) > MAX_SINGLE_CODE_UNIT) 2 else 1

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
            if (next == null || isLineTerminator(next)) return index
            index += 1 + escapedCharacterLength(code, index + 1)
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
        if ("singleQuotedChar" in required && code[index] == '\'') return@TokenRule SINGLE_QUOTED_CHAR(code, index)

        val opening = openings.firstOrNull { it.opensAt(code, index) } ?: return@TokenRule null

        code.substring(index, stringEnd(code, index + opening.text.length, opening.form))
    }
}

private fun compile(profile: SyntaxProfile): CodeScanner {
    val required = profile.requires.toSet()

    if ("plain" in required || required.any { it !in KNOWN_REQUIREMENTS }) return PLAIN

    val css = "css" in required
    val markup = "markup" in required
    val word = if ("hyphenatedWords" in required) HYPHENATED_WORD else WORD

    val special =
        listOfNotNull(
            TokenRule(RuleKind.Keyword, C_DIRECTIVE).takeIf { "cDirective" in required },
            TokenRule(RuleKind.Keyword, PHP_TAG).takeIf { "php" in required },
            TokenRule(RuleKind.Keyword, ::markupTag).takeIf { markup },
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
                    TokenRule(RuleKind.Keyword, AT_RULE).takeIf { css },
                    TokenRule(RuleKind.Number, if (css) CSS_NUMBER else NUMBER).takeIf { !markup },
                    TokenRule(RuleKind.Word, if (css) CSS_WORD else word),
                ),
    )
}

/** A catalog's scanners, each compiled once when a listing first names its language. */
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

        /** The catalog the app shipped with, for previews and tests. */
        val Bundled: CodeSyntax get() = of(CodeLanguages.Bundled)
    }
}
