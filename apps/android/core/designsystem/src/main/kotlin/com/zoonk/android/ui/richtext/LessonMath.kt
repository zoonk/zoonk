package com.zoonk.android.ui.richtext

import android.content.res.Resources
import androidx.compose.runtime.Immutable
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.BaselineShift
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.em
import com.zoonk.android.R
import java.text.Normalizer

/**
 * The words a screen reader says for a formula's structure, in the learner's language: main's
 * KaTeX draws MathML, which screen readers read as "x squared" or "a over b".
 */
@Immutable
data class MathWords(
    val squared: String,
    val cubed: String,
    val power: (exponent: String) -> String,
    val subscript: (index: String) -> String,
    val fraction: (numerator: String, denominator: String) -> String,
    val root: (radicand: String) -> String,
    val cubeRoot: (radicand: String) -> String,
    val nthRoot: (index: String, radicand: String) -> String,
    val bar: (base: String) -> String,
    val dot: (base: String) -> String,
    val hat: (base: String) -> String,
    val tilde: (base: String) -> String,
    val vector: (base: String) -> String,
    val boxed: (String) -> String,
    val cancelled: (String) -> String,
    val underlined: (String) -> String,
    val actuarial: (String) -> String,
    val choose: (String, String) -> String,
    val above: (String, String) -> String,
    val below: (String, String) -> String,
    val overbrace: (String) -> String,
    val underbrace: (String) -> String,
    val unknown: String,
    val floor: String,
    val ceiling: String,
    val either: String,
    val both: String,
    val xor: String,
    val therefore: String,
    val because: String,
    val arrow: String,
    val modulo: String,
    val composed: String,
    val fromTo: (lower: String, upper: String) -> String,
    val over: (lower: String) -> String,
    val upTo: (upper: String) -> String,
) {
    companion object {
        fun from(resources: Resources): MathWords =
            MathWords(
                squared = resources.getString(R.string.richtext_math_squared),
                cubed = resources.getString(R.string.richtext_math_cubed),
                power = { resources.getString(R.string.richtext_math_power, it) },
                subscript = { resources.getString(R.string.richtext_math_subscript, it) },
                fraction = { numerator, denominator -> resources.getString(R.string.richtext_math_fraction, numerator, denominator) },
                root = { resources.getString(R.string.richtext_math_root, it) },
                cubeRoot = { resources.getString(R.string.richtext_math_cube_root, it) },
                nthRoot = { index, radicand -> resources.getString(R.string.richtext_math_nth_root, index, radicand) },
                bar = { resources.getString(R.string.richtext_math_bar, it) },
                dot = { resources.getString(R.string.richtext_math_dot, it) },
                hat = { resources.getString(R.string.richtext_math_hat, it) },
                tilde = { resources.getString(R.string.richtext_math_tilde, it) },
                vector = { resources.getString(R.string.richtext_math_vector, it) },
                boxed = { resources.getString(R.string.richtext_math_boxed, it) },
                cancelled = { resources.getString(R.string.richtext_math_cancelled, it) },
                underlined = { resources.getString(R.string.richtext_math_underlined, it) },
                actuarial = { resources.getString(R.string.richtext_math_actuarial, it) },
                choose = { value, base -> resources.getString(R.string.richtext_math_choose, value, base) },
                above = { value, base -> resources.getString(R.string.richtext_math_above, value, base) },
                below = { value, base -> resources.getString(R.string.richtext_math_below, value, base) },
                overbrace = { resources.getString(R.string.richtext_math_overbrace, it) },
                underbrace = { resources.getString(R.string.richtext_math_underbrace, it) },
                unknown = resources.getString(R.string.richtext_math_unknown),
                floor = resources.getString(R.string.richtext_math_floor),
                ceiling = resources.getString(R.string.richtext_math_ceiling),
                either = resources.getString(R.string.richtext_math_either),
                both = resources.getString(R.string.richtext_math_both),
                xor = resources.getString(R.string.richtext_math_xor),
                therefore = resources.getString(R.string.richtext_math_therefore),
                because = resources.getString(R.string.richtext_math_because),
                arrow = resources.getString(R.string.richtext_math_arrow),
                modulo = resources.getString(R.string.richtext_math_modulo),
                composed = resources.getString(R.string.richtext_math_composed),
                fromTo = { lower, upper -> resources.getString(R.string.richtext_math_from_to, lower, upper) },
                over = { resources.getString(R.string.richtext_math_over, it) },
                upTo = { resources.getString(R.string.richtext_math_up_to, it) },
            )
    }
}

data class TypesetMath(
    val text: AnnotatedString,
    val spoken: String,
)

/**
 * Some structured AI responses include JSON-escaped LaTeX commands as literal learner text, such
 * as `\\rightarrow`; main accepts that over-escaped shape, so this does too. Over-escaping doubles
 * `\begin` as well, so beside a plain `\begin` it's a row break.
 */
private val OVER_ESCAPED = Regex("""(?:\\\\){2}|\\\\[A-Za-z]+""")
private val ENVIRONMENT = Regex("""(?<!\\)\\begin\s*\{""")

/** A raised ring is a degree sign (`90^\circ`); on the line it composes functions (`f \circ g`). */
private val RAISED_RING = Regex("""(\^\s*\{?\s*)\\circ(?![A-Za-z])""")
private val SPACES = Regex("\\s+")

/**
 * Main draws LaTeX with KaTeX; this sets it as text, as Apple's `LessonMath` does, so it wraps and
 * scales with the font size, and TalkBack reads `spoken`.
 */
fun typesetMath(
    latex: String,
    words: MathWords,
): TypesetMath {
    val repaired =
        if (ENVIRONMENT.containsMatchIn(latex)) {
            latex
        } else {
            latex.replace(OVER_ESCAPED) { it.value.drop(if (it.value.endsWith('\\')) 2 else 1) }
        }
    val source = repaired.replace(RAISED_RING) { "${it.groupValues[1]}\\degree" }
    val piece = MathParser(source, words).parse(until = null, style = Script.Normal)
    return TypesetMath(piece.forDisplay(), piece.spoken.trim().replace(SPACES, " "))
}

private data class Script(
    val offset: Float = 0f,
    val size: Float = 1f,
) {
    val shift get() = if (size == 1f) null else BaselineShift(offset)

    fun child(
        raise: Boolean,
        label: Boolean = false,
    ): Script {
        val distance =
            when {
                label -> if (raise) 0.82f else -0.82f
                raise -> 0.37f
                else -> -0.19f
            }
        return Script(offset + size * distance, (size * 0.75f).coerceAtLeast(0.62f))
    }

    companion object {
        val Normal = Script()
    }
}

private data class Piece(
    val text: AnnotatedString,
    val spoken: String,
) {
    operator fun plus(other: Piece): Piece = Piece(text + other.text, spoken + other.spoken)

    val plain: String get() = text.text

    fun forDisplay(): AnnotatedString {
        val keepsTogether = plain.split(' ').none { it.length > SHORT_FORMULA }
        val shown = if (keepsTogether) plain.replace(BREAKABLE_GAP, OPERATOR_GAP.single()) else plain

        return buildAnnotatedString {
            append(AnnotatedString(shown.replace(RING, '°'), text.spanStyles))
            text.getStringAnnotations(0, text.length).forEach { addStringAnnotation(it.tag, it.item, it.start, it.end) }
            plain.indices.filter { plain[it] == RING }.forEach { addStyle(SpanStyle(baselineShift = ON_THE_LINE), it, it + 1) }
        }
    }

    companion object {
        val Empty = Piece(AnnotatedString(""), "")
    }
}

internal const val MATH_MARK = "zoonk.math"

/** A thin gap around relations and operators, as KaTeX spaces `=` and `+`. */
private const val OPERATOR_GAP = "\u00A0"

/** Keep short terms together between natural breaks in prose or before ±, even in a compound formula. */
private const val SHORT_FORMULA = 20

private const val BREAKABLE_GAP = '\u2005'

/**
 * Function composition. The font has no such ring, and the system's is as faint as a dot. Its degree sign is the same ring in
 * the letters' weight, so that stands on the line instead.
 */
private const val RING = '∘'
private val ON_THE_LINE = BaselineShift(-0.33f)

private const val FUNCTION_GAP = "\u2006"

/** The longest part a fraction sets small around its slash. */
private const val SHORT_TERM = 4

/** Marks a one-word `\text`, so a fraction can tell one word ("distance") from side-by-side symbols or words ("RT", "total time"). */
private const val WORD = "math-word"

/** One number, its digits grouped by any space ("12 000", "1,89"). */
private val NUMBER = Regex("[0-9][0-9.,\u0020\u00A0\u2005\u2006\u2009\u202F]*")

private class MathParser(
    private val source: String,
    private val words: MathWords,
) {
    private var index = 0

    /** The matrices and systems being read, innermost last. */
    private val environments = ArrayDeque<String>()

    fun parse(
        until: Char?,
        style: Script,
    ): Piece {
        var result = Piece.Empty

        while (index < source.length) {
            val character = source[index]

            if (character == until) {
                index++
                return result
            }

            result +=
                when (character) {
                    '\\' -> {
                        spaced(command(style), result, style)
                    }

                    '{' -> {
                        index++
                        val group = parse(until = '}', style = style)
                        // A script after braces applies to the whole group, as KaTeX sets it: {(x+1)/2}² is ((x + 1)/2)², and {2³}² is (2³)².
                        val next = source.drop(index).trimStart().firstOrNull()
                        val apart = next != null && next in SCRIPT_MARKS && (!group.isSingleTerm(style) || group.endsInScript(style))
                        if (apart) group.scriptBase(style) else group
                    }

                    '^', '_' -> {
                        if (result.plain.lastOrNull() in LIMIT_OPERATORS) {
                            limits(style)
                        } else {
                            index++
                            script(character == '^', style)
                        }
                    }

                    '&' -> {
                        index++
                        val isAligned = environments.lastOrNull()?.contains("align") ?: true
                        run(if (isAligned) "" else "$OPERATOR_GAP$OPERATOR_GAP", style, italic = false).copy(spoken = " ")
                    }

                    ' ', '\n', '\t' -> {
                        index++
                        Piece.Empty
                    }

                    '~' -> {
                        index++
                        run(" ", style, italic = false)
                    }

                    else -> {
                        index++
                        val text = if (character == '-') "\u2212" else character.toString()
                        spaced(run(text, style, italic = character.isLetter()), result, style)
                    }
                }
        }

        return result
    }

    /**
     * A relation or operator, set apart by a gap (not in an exponent or index). A sign that starts
     * an expression or follows an operator, a bracket or a comma stays with its number: `−3`.
     */
    private fun spaced(
        piece: Piece,
        result: Piece,
        style: Script,
    ): Piece {
        val text = piece.plain
        val isBinary = text in BINARY_OPERATORS

        if (style != Script.Normal || !(isBinary || text in RELATIONS)) return piece

        val last = result.plain.lastOrNull()
        if (isBinary && (last == null || last in "$OPERATOR_GAP\n([{,")) return piece

        val gap = Piece(AnnotatedString(OPERATOR_GAP), " ")
        val space = if (text == "±" || text == "∓") " " else BREAKABLE_GAP.toString()
        val before = Piece(AnnotatedString(space), " ")
        return before + piece + gap
    }

    private fun script(
        raise: Boolean,
        line: Script,
    ): Piece {
        val piece = argument(line.child(raise))
        val said = piece.spoken.trim()

        val spoken =
            when {
                said.isEmpty() || said in ATTACHED_MARKS -> said
                !raise -> " ${words.subscript(said)} "
                said == "2" -> " ${words.squared} "
                said == "3" -> " ${words.cubed} "
                else -> " ${words.power(said)} "
            }
        return Piece(piece.text, spoken)
    }

    /** Where a sum or an integral starts and ends, said as limits and never as an index and a power. */
    private fun limits(line: Script): Piece {
        var result = Piece.Empty
        var lower = ""
        var upper = ""
        skipWhitespace()

        while (index < source.length && source[index] in SCRIPT_MARKS) {
            val raise = source[index++] == '^'
            val piece = argument(line.child(raise))
            result += piece
            if (raise) upper = piece.spoken.trim() else lower = piece.spoken.trim()
            skipWhitespace()
        }

        val spoken =
            when {
                lower.isNotEmpty() && upper.isNotEmpty() -> " ${words.fromTo(lower, upper)} "
                lower.isNotEmpty() -> " ${words.over(lower)} "
                upper.isNotEmpty() -> " ${words.upTo(upper)} "
                else -> ""
            }
        return result.copy(spoken = spoken)
    }

    /** The end of a row, with its optional gap: `\\[4pt]`. */
    private fun rowBreak(style: Script): Piece {
        // A bracket after a space starts the next row instead.
        if (source.getOrNull(index) == '[') optional(style)
        skipWhitespace()
        if (source.startsWith("\\end{", index)) return Piece.Empty
        // Each row wears the brackets, since text can't draw one as tall as the rows.
        val brackets = BRACKETS[environments.lastOrNull()]
        val rows = bracket(brackets?.second, style) + run("\n", style, italic = false) + bracket(brackets?.first, style)
        return rows.copy(spoken = ", ")
    }

    private fun bracket(
        text: String?,
        style: Script,
    ): Piece = if (text == null) Piece.Empty else run(text, style, italic = false).copy(spoken = "")

    private fun scriptArgument(style: Script): Piece {
        if (index >= source.length) return Piece.Empty

        val character = source[index]

        if (character == '{') {
            index++
            return parse(until = '}', style = style)
        }

        if (character == '\\') return command(style)

        index++
        return run(if (character == '-') "\u2212" else character.toString(), style, italic = character.isLetter())
    }

    private fun skipWhitespace() {
        while (index < source.length && source[index] in " \t\r\n") index++
    }

    /** A root's optional index (`\sqrt[3]{8}`), set raised before the radical: ³√8. */
    private fun optional(style: Script): Piece {
        skipWhitespace()
        if (index >= source.length || source[index] != '[') return Piece.Empty

        index++
        return parse(until = ']', style = style)
    }

    private fun spokenRoot(
        rootIndex: String,
        radicand: String,
    ): String =
        when (rootIndex) {
            "", "2" -> words.root(radicand)
            "3" -> words.cubeRoot(radicand)
            else -> words.nthRoot(rootIndex, radicand)
        }

    private fun argument(style: Script): Piece {
        skipWhitespace()
        return scriptArgument(style)
    }

    private fun textArgument(
        style: Script,
        doubleStruck: Boolean = false,
    ): Piece {
        skipWhitespace()
        if (source.getOrNull(index) != '{') return Piece.Empty

        index++
        var result = Piece.Empty
        while (index < source.length && source[index] != '}') {
            result +=
                when (source[index]) {
                    '\\' -> {
                        command(style)
                    }

                    '{' -> {
                        textArgument(style, doubleStruck)
                    }

                    else -> {
                        val start = index
                        while (index < source.length && source[index] !in "\\{}") index++
                        val text = source.substring(start, index)
                        val letters = if (doubleStruck) text.map { DOUBLE_STRUCK[it] ?: it }.joinToString("") else text
                        run(letters, style, italic = false)
                    }
                }
        }
        if (index < source.length) index++
        return result
    }

    private fun command(style: Script): Piece {
        index++
        val start = index
        while (index < source.length && source[index].isLetter()) index++
        val name = source.substring(start, index)

        if (name.isEmpty()) {
            if (index >= source.length) return Piece.Empty
            val character = source[index++]
            if (character == '\\' && environments.isNotEmpty()) return rowBreak(style)

            return when (character) {
                '!' -> Piece.Empty
                ',', ';', ':', ' ', '\\' -> run(" ", style, italic = false)
                else -> run(character.toString(), style, italic = false)
            }
        }

        return when (name) {
            "text", "mathrm", "textrm", "operatorname", "mbox", "textnormal" -> {
                if (name == "operatorname" && source.getOrNull(index) == '*') index++
                val words = textArgument(style)
                if (words.plain.any(Char::isWhitespace)) {
                    words
                } else {
                    Piece(
                        buildAnnotatedString {
                            append(words.text)
                            addStringAnnotation(WORD, "", 0, length)
                        },
                        words.spoken,
                    )
                }
            }

            "mathit", "textit", "emph" -> {
                styled(argument(style), SpanStyle(fontStyle = FontStyle.Italic))
            }

            "mathbf", "textbf", "boldsymbol", "bm" -> {
                styled(argument(style), SpanStyle(fontWeight = FontWeight.Bold))
            }

            "mathbb" -> {
                textArgument(style, doubleStruck = true)
            }

            "mathcal", "mathsf", "mathtt", "mathscr" -> {
                argument(style)
            }

            "underline", "boxed", "fbox", "cancel", "bcancel", "xcancel", "sout", "angl", "overbrace", "underbrace" -> {
                val body = if (name == "fbox") textArgument(style) else argument(style)
                val value = body.spoken.trim()
                val spoken =
                    when (name) {
                        "underline" -> words.underlined(value)
                        "boxed", "fbox" -> words.boxed(value)
                        "angl" -> words.actuarial(value)
                        "overbrace" -> words.overbrace(value)
                        "underbrace" -> words.underbrace(value)
                        else -> words.cancelled(value)
                    }
                val marked =
                    when (name) {
                        "underline" -> {
                            styled(body, SpanStyle(textDecoration = TextDecoration.Underline))
                        }

                        "sout" -> {
                            styled(body, SpanStyle(textDecoration = TextDecoration.LineThrough))
                        }

                        "boxed", "fbox", "angl" -> {
                            val pad = run("\u202f", style, italic = false)
                            (pad + body + pad).marked(name)
                        }

                        else -> {
                            body.marked(name)
                        }
                    }
                marked.copy(spoken = " $spoken ")
            }

            "overset", "underset", "stackrel" -> {
                val above = name != "underset"
                val label = argument(style.child(above, label = true))
                val base = argument(style)
                val say = if (above) words.above else words.below
                base.stack(label).copy(spoken = " ${say(label.spoken.trim(), base.spoken.trim())} ")
            }

            "xrightarrow" -> {
                val below = optional(style.child(false, label = true))
                val above = argument(style.child(true, label = true))
                val arrow = run("⟶", style, italic = false)
                val top = if (above.plain.isEmpty()) words.arrow else words.above(above.spoken.trim(), words.arrow)
                val speech = if (below.plain.isEmpty()) top else words.below(below.spoken.trim(), top)
                val gap = run(OPERATOR_GAP, style, italic = false)
                (gap + arrow.stack(above).stack(below) + gap).copy(spoken = " $speech ")
            }

            "binom", "dbinom", "tbinom" -> {
                val top = argument(style.child(true))
                val bottom = argument(style.child(false))
                top.stack(bottom).bracketed(style).copy(spoken = " ${words.choose(top.spoken.trim(), bottom.spoken.trim())} ")
            }

            "pmod" -> {
                val gap = run(OPERATOR_GAP, style, italic = false).copy(spoken = " ")
                gap + (run("mod", style, italic = false).copy(spoken = words.modulo) + gap + argument(style)).bracketed(style)
            }

            "not" -> {
                val relation = argument(style)
                val negated = Normalizer.normalize(relation.plain + "\u0338", Normalizer.Form.NFC)
                if (negated.length == 1) run(negated, style, italic = false) else run("¬", style, italic = false) + relation
            }

            "frac", "dfrac", "tfrac", "cfrac" -> {
                val start = index
                val numerator = argument(style)
                val denominator = argument(style)
                val spoken = " ${words.fraction(numerator.spoken.trim(), denominator.spoken.trim())} "
                val fraction =
                    if (numerator.isShortTerm() && denominator.isShortTerm()) {
                        // A short fraction (1⁄4, GM⁄r) sets its parts small around a fraction slash; nothing in them needs to rise further.
                        index = start
                        val raised = argument(style.child(true))
                        val lowered = argument(style.child(false))
                        Piece((raised + run("\u2044", style, italic = false) + lowered).text, spoken)
                    } else {
                        // A longer one stays at full size, its parts grouped, so its own exponents and roots read: (−b ± √b²−4ac)/(2a).
                        val slash = run("/", style, italic = false)
                        Piece((numerator.grouped(style) + slash + denominator.grouped(style)).text, spoken)
                    }
                // A script after a fraction applies to the whole quotient, as KaTeX sets it: ((x + 1)/2)².
                val next = source.drop(index).trimStart().firstOrNull()
                if (next != null && next in SCRIPT_MARKS) fraction.scriptBase(style) else fraction
            }

            "sqrt" -> {
                val rootIndex = optional(style.child(true))
                val radicand = argument(style)
                val open = rootIndex + run("√", style, italic = false)
                val text =
                    if (radicand.plain.length > 1) {
                        open + run("(", style, italic = false) + radicand + run(")", style, italic = false)
                    } else {
                        open + radicand
                    }
                Piece(text.text, " ${spokenRoot(rootIndex.spoken.trim(), radicand.spoken.trim())} ")
            }

            "vec", "hat", "bar", "overline", "dot", "tilde", "widehat", "overrightarrow" -> {
                val base = argument(style)
                val said = base.spoken.trim()
                val spoken =
                    when (name) {
                        "vec", "overrightarrow" -> words.vector(said)
                        "hat", "widehat" -> words.hat(said)
                        "bar", "overline" -> words.bar(said)
                        "dot" -> words.dot(said)
                        else -> words.tilde(said)
                    }
                Piece(accented(base, ACCENTS.getValue(name)).text, " $spoken ")
            }

            "begin" -> {
                val environment = textArgument(style).plain
                if (environment == "array") textArgument(style)
                environments.addLast(environment)
                bracket(BRACKETS[environment]?.first, style)
            }

            "end" -> {
                val environment = textArgument(style).plain
                environments.removeLastOrNull()
                bracket(BRACKETS[environment]?.second, style)
            }

            "color", "textcolor" -> {
                textArgument(style)
                Piece.Empty
            }

            in DELIMITERS -> {
                // A dot is a side with no bracket: `\left.`.
                val start = index
                skipWhitespace()
                if (source.getOrNull(index) == '.') index++ else index = start
                Piece.Empty
            }

            "displaystyle", "textstyle", "limits", "nolimits", "hline" -> {
                Piece.Empty
            }

            "quad", "qquad" -> {
                run("  ", style, italic = false)
            }

            in FUNCTIONS -> {
                val next = source.drop(index).trimStart().firstOrNull()
                val isApplied = next != null && (next.isLetterOrDigit() || next in "\\{")
                val function = run(name, style, italic = false)
                if (isApplied) function + run(FUNCTION_GAP, style, italic = false).copy(spoken = " ") else function
            }

            else -> {
                val symbol = SYMBOLS[name]
                if (symbol == null) {
                    val unknown = run("?", style, italic = false).copy(spoken = " ${words.unknown} ")
                    skipWhitespace()
                    if (source.getOrNull(index) == '{') unknown + argument(style).bracketed(style) else unknown
                } else {
                    run(symbol, style, italic = false)
                }
            }
        }
    }

    private fun followedByPower(): Boolean {
        var next = index
        while (next < source.length && source[next].isWhitespace()) next++
        return source.getOrNull(next) == '^'
    }

    private fun run(
        text: String,
        style: Script,
        italic: Boolean,
    ): Piece {
        val span =
            SpanStyle(
                fontSize = if (style == Script.Normal) TextUnit.Unspecified else style.size.em,
                baselineShift = style.shift,
                fontStyle = if (italic) FontStyle.Italic else null,
                // Geist's synthetic italic leans past its advance at the height of a power.
                letterSpacing =
                    when {
                        !italic -> TextUnit.Unspecified
                        followedByPower() -> 0.26.em
                        source.getOrNull(index)?.isLetterOrDigit() == true -> TextUnit.Unspecified
                        else -> 0.1.em
                    },
            )

        return Piece(
            buildAnnotatedString { withStyle(span) { append(text) } },
            when (text) {
                "⟶" -> " ${words.arrow} "
                "⌊" -> " ${words.floor} "
                "⌈" -> " ${words.ceiling} "
                "⌋", "⌉" -> " "
                "⊻" -> " ${words.xor} "
                "∨" -> " ${words.either} "
                "∧" -> " ${words.both} "
                "∴" -> " ${words.therefore} "
                "∵" -> " ${words.because} "
                "∘" -> " ${words.composed} "
                "mod" -> " ${words.modulo} "
                else -> SPOKEN_SYMBOLS[text] ?: text
            },
        )
    }

    /** A single number or name, such as 30, 1,89 or GM: no operator, no root, no script inside. */
    private fun Piece.isShortTerm(): Boolean =
        plain.length <= SHORT_TERM && plain.none { it == OPERATOR_GAP.single() || it in "√/\u2044" } &&
            text.spanStyles.none { it.item.baselineShift != null }

    /** A sum or a product takes brackets beside the slash; one number, one word or one symbol with its script needs none. */
    private fun Piece.grouped(style: Script): Piece = if (isSingleTerm(style)) this else bracketed(style)

    private fun Piece.bracketed(style: Script): Piece = run("(", style, italic = false) + this + run(")", style, italic = false)

    /** A group a script applies to as a whole, bracketed on screen and followed by a pause when spoken: "3 over 2, squared". */
    private fun Piece.scriptBase(style: Script): Piece = Piece(bracketed(style).text, "${spoken.trimEnd()}, ")

    private fun Piece.endsInScript(style: Script): Boolean =
        text.spanStyles.any { it.end == plain.length && it.item.baselineShift.let { shift -> shift != null && shift != style.shift } }

    /**
     * Read from the marks the parser set, not the letters: "distance" is one `\text` word, while side-by-side symbols ("RT",
     * "μ₀ε₀") are a product; a power or a subscript ("r²", "v₀") belongs to the symbol before it. Inside an exponent, the
     * exponent's own line is the base, so its "x+1" is still a sum.
     */
    private fun Piece.isSingleTerm(style: Script): Boolean {
        val line = style.shift
        val scripted = text.spanStyles.filter { it.item.baselineShift.let { shift -> shift != null && shift != line } }
        val base = plain.indices.filterNot { at -> scripted.any { at >= it.start && at < it.end } || plain[at].isWhitespace() }
        val baseText = base.map { plain[it] }.joinToString("")
        val words = text.getStringAnnotations(WORD, 0, plain.length)
        return when {
            baseText.length <= 1 -> true
            NUMBER.matches(baseText) -> true
            else -> words.any { word -> base.all { at -> at >= word.start && at < word.end } }
        }
    }

    private fun Piece.marked(kind: String): Piece =
        copy(
            text =
                buildAnnotatedString {
                    append(this@marked.text)
                    if (length > 0) addStringAnnotation(MATH_MARK, kind, 0, length)
                },
        )

    private fun Piece.stack(other: Piece): Piece =
        if (plain.isEmpty() || other.plain.isEmpty()) this + other else (this + other).marked("stack:${plain.length}")

    private fun styled(
        piece: Piece,
        style: SpanStyle,
    ): Piece = Piece(buildAnnotatedString { withStyle(style) { append(piece.text) } }, piece.spoken)

    private fun accented(
        piece: Piece,
        accent: Char,
    ): Piece {
        val text =
            buildAnnotatedString {
                piece.text.text.forEach { character ->
                    append(character)
                    append(accent)
                }
                piece.text.spanStyles.forEach { addStyle(it.item, it.start * 2, it.end * 2) }
            }

        return Piece(text, piece.spoken)
    }

    companion object {
        const val SCRIPT_MARKS = "^_"

        val RELATIONS =
            setOf(
                "⟶",
                "⟵",
                "⟷",
                "⟹",
                "⟸",
                "⟺",
                "⇌",
                "⇋",
                "⊃",
                "⊇",
                "⊄",
                "⊅",
                "⊈",
                "⊉",
                "≰",
                "≱",
                "≢",
                "∋",
                "∌",
                "∤",
                "∦",
                "∴",
                "∵",
                "=",
                "<",
                ">",
                "≤",
                "≥",
                "≠",
                "≈",
                "≡",
                "∼",
                "≃",
                "≅",
                "∝",
                "→",
                "←",
                "↔",
                "⇒",
                "⇐",
                "⇔",
                "↦",
                "∈",
                "∉",
                "⊂",
                "⊆",
                "≪",
                "≫",
                "⩽",
                "⩾",
            )

        val BINARY_OPERATORS = setOf("∖", "⊕", "⊗", "∨", "∧", "⊻", "mod", "+", "\u2212", "×", "÷", "·", "±", "∓", "∪", "∩", "∗", "⋆", "∘")

        /** Their scripts are where they start and end, never an index and a power. */
        val LIMIT_OPERATORS = setOf('∑', '∏', '∫', '∮')

        val DELIMITERS =
            setOf("left", "right", "middle") +
                listOf("big", "Big", "bigg", "Bigg").flatMap { listOf(it, "${it}l", "${it}r") }

        val BRACKETS =
            mapOf<String, Pair<String, String?>>(
                "pmatrix" to ("(" to ")"),
                "bmatrix" to ("[" to "]"),
                "Bmatrix" to ("{" to "}"),
                "vmatrix" to ("|$OPERATOR_GAP" to "$OPERATOR_GAP|"),
                "Vmatrix" to ("‖$OPERATOR_GAP" to "$OPERATOR_GAP‖"),
                "cases" to ("{" to null),
            )

        /** Marks an exponent attaches to its base, said as themselves ("90°", "f′"). */
        val ATTACHED_MARKS = setOf("°", "′", "″", "∗", "*", "+", "−")

        val SPOKEN_SYMBOLS = mapOf("·" to "×")

        val FUNCTIONS =
            setOf(
                "log",
                "ln",
                "lg",
                "sin",
                "cos",
                "tan",
                "sec",
                "csc",
                "cot",
                "arcsin",
                "arccos",
                "arctan",
                "sinh",
                "cosh",
                "tanh",
                "exp",
                "min",
                "max",
                "lim",
                "det",
                "gcd",
                "deg",
                "sup",
                "inf",
                "arg",
            )

        val ACCENTS =
            mapOf(
                "vec" to '\u20D7',
                "overrightarrow" to '\u20D7',
                "hat" to '\u0302',
                "widehat" to '\u0302',
                "bar" to '\u0304',
                "overline" to '\u0305',
                "dot" to '\u0307',
                "tilde" to '\u0303',
            )

        val DOUBLE_STRUCK = mapOf('R' to 'ℝ', 'N' to 'ℕ', 'Z' to 'ℤ', 'Q' to 'ℚ', 'C' to 'ℂ')

        val SYMBOLS =
            mapOf(
                "longrightarrow" to "⟶",
                "longleftarrow" to "⟵",
                "longleftrightarrow" to "⟷",
                "Longrightarrow" to "⟹",
                "Longleftarrow" to "⟸",
                "Longleftrightarrow" to "⟺",
                "rightleftharpoons" to "⇌",
                "leftrightharpoons" to "⇋",
                "gets" to "←",
                "lvert" to "|",
                "rvert" to "|",
                "vert" to "|",
                "Vert" to "‖",
                "lVert" to "‖",
                "rVert" to "‖",
                "langle" to "⟨",
                "rangle" to "⟩",
                "lbrace" to "{",
                "rbrace" to "}",
                "setminus" to "∖",
                "oplus" to "⊕",
                "otimes" to "⊗",
                "supset" to "⊃",
                "supseteq" to "⊇",
                "nsubseteq" to "⊈",
                "nsupseteq" to "⊉",
                "nleq" to "≰",
                "ngeq" to "≱",
                "nexists" to "∄",
                "notni" to "∌",
                "ni" to "∋",
                "nmid" to "∤",
                "nparallel" to "∦",
                "impliedby" to "⇐",
                "times" to "×",
                "cdot" to "·",
                "cdotp" to "·",
                "div" to "÷",
                "pm" to "±",
                "mp" to "∓",
                "ast" to "∗",
                "star" to "⋆",
                "leq" to "≤",
                "le" to "≤",
                "leqslant" to "⩽",
                "geq" to "≥",
                "ge" to "≥",
                "geqslant" to "⩾",
                "lt" to "<",
                "gt" to ">",
                "neq" to "≠",
                "ne" to "≠",
                "approx" to "≈",
                "equiv" to "≡",
                "sim" to "∼",
                "simeq" to "≃",
                "cong" to "≅",
                "propto" to "∝",
                "ll" to "≪",
                "gg" to "≫",
                "infty" to "∞",
                "to" to "→",
                "rightarrow" to "→",
                "leftarrow" to "←",
                "leftrightarrow" to "↔",
                "uparrow" to "↑",
                "downarrow" to "↓",
                "mapsto" to "↦",
                "Rightarrow" to "⇒",
                "Leftarrow" to "⇐",
                "Leftrightarrow" to "⇔",
                "implies" to "⇒",
                "iff" to "⇔",
                "sum" to "∑",
                "prod" to "∏",
                "int" to "∫",
                "oint" to "∮",
                "partial" to "∂",
                "nabla" to "∇",
                "circ" to "∘",
                "degree" to "°",
                "angle" to "∠",
                "triangle" to "△",
                "square" to "□",
                "perp" to "⊥",
                "parallel" to "∥",
                "mid" to "∣",
                "in" to "∈",
                "notin" to "∉",
                "subset" to "⊂",
                "subseteq" to "⊆",
                "cup" to "∪",
                "cap" to "∩",
                "emptyset" to "∅",
                "varnothing" to "∅",
                "forall" to "∀",
                "exists" to "∃",
                "neg" to "¬",
                "lfloor" to "⌊",
                "rfloor" to "⌋",
                "lceil" to "⌈",
                "rceil" to "⌉",
                "vee" to "∨",
                "wedge" to "∧",
                "veebar" to "⊻",
                "therefore" to "∴",
                "because" to "∵",
                "bmod" to "mod",
                "mod" to "mod",
                "land" to "∧",
                "lor" to "∨",
                "ldots" to "…",
                "cdots" to "⋯",
                "dots" to "…",
                "colon" to ":",
                "percent" to "%",
                "prime" to "′",
                "checkmark" to "✓",
                "ell" to "ℓ",
                "hbar" to "ℏ",
                "alpha" to "α",
                "beta" to "β",
                "gamma" to "γ",
                "delta" to "δ",
                "epsilon" to "ε",
                "varepsilon" to "ε",
                "zeta" to "ζ",
                "eta" to "η",
                "theta" to "θ",
                "vartheta" to "ϑ",
                "iota" to "ι",
                "kappa" to "κ",
                "lambda" to "λ",
                "mu" to "μ",
                "nu" to "ν",
                "xi" to "ξ",
                "pi" to "π",
                "rho" to "ρ",
                "varrho" to "ϱ",
                "sigma" to "σ",
                "tau" to "τ",
                "upsilon" to "υ",
                "phi" to "φ",
                "varphi" to "φ",
                "chi" to "χ",
                "psi" to "ψ",
                "omega" to "ω",
                "Gamma" to "Γ",
                "Delta" to "Δ",
                "Theta" to "Θ",
                "Lambda" to "Λ",
                "Xi" to "Ξ",
                "Pi" to "Π",
                "Sigma" to "Σ",
                "Upsilon" to "Υ",
                "Phi" to "Φ",
                "Psi" to "Ψ",
                "Omega" to "Ω",
            )
    }
}
