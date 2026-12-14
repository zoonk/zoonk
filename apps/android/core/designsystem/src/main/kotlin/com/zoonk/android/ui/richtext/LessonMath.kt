package com.zoonk.android.ui.richtext

import android.content.res.Resources
import androidx.compose.runtime.Immutable
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.BaselineShift
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.em
import com.zoonk.android.R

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
            )
    }
}

data class TypesetMath(
    val text: AnnotatedString,
    val spoken: String,
)

/**
 * Some structured AI responses include JSON-escaped LaTeX commands as literal learner text, such
 * as `\\rightarrow`; main accepts that over-escaped shape, so this does too.
 */
private val OVER_ESCAPED_COMMAND = Regex("\\\\\\\\[A-Za-z]+")
private val SPACES = Regex("\\s+")

/**
 * Main draws LaTeX with KaTeX; this sets it as text, as Apple's `LessonMath` does, so it wraps and
 * scales with the font size, and TalkBack reads `spoken`.
 */
fun typesetMath(
    latex: String,
    words: MathWords,
): TypesetMath {
    val source = latex.replace(OVER_ESCAPED_COMMAND) { it.value.substring(1) }
    val piece = MathParser(source, words).parse(until = null, style = Script.Normal)
    return TypesetMath(piece.forDisplay(), piece.spoken.trim().replace(SPACES, " "))
}

private enum class Script { Normal, Superscript, Subscript }

private data class Piece(
    val text: AnnotatedString,
    val spoken: String,
) {
    operator fun plus(other: Piece): Piece = Piece(text + other.text, spoken + other.spoken)

    val plain: String get() = text.text

    fun forDisplay(): AnnotatedString {
        if (BREAKABLE_GAP !in plain || plain.split(' ').any { it.length > SHORT_FORMULA }) return text

        return buildAnnotatedString {
            var start = 0
            plain.forEachIndexed { index, char ->
                if (char == BREAKABLE_GAP) {
                    append(text.subSequence(start, index))
                    append(OPERATOR_GAP)
                    start = index + 1
                }
            }
            append(text.subSequence(start, plain.length))
        }
    }

    companion object {
        val Empty = Piece(AnnotatedString(""), "")
    }
}

/** A thin gap around relations and operators, as KaTeX spaces `=` and `+`. */
private const val OPERATOR_GAP = "\u00A0"

/** Keep short terms together between natural breaks in prose or before ±, even in a compound formula. */
private const val SHORT_FORMULA = 20

private const val BREAKABLE_GAP = '\u2005'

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
                        index++
                        script(if (character == '^') Script.Superscript else Script.Subscript, style)
                    }

                    ' ', '&', '\n', '\t' -> {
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
        if (isBinary && (last == null || last in "$OPERATOR_GAP([{,")) return piece

        val gap = Piece(AnnotatedString(OPERATOR_GAP), " ")
        val space = if (text == "±" || text == "∓") " " else BREAKABLE_GAP.toString()
        val before = Piece(AnnotatedString(space), " ")
        return before + piece + gap
    }

    /** A [kind] of script on the [line] it's written on; one already raised or lowered can't move a second level, so it's written out: x^2. */
    private fun script(
        kind: Script,
        line: Script,
    ): Piece {
        val nested = line != Script.Normal
        val piece = argument(if (nested) line else kind)
        val said = piece.spoken.trim()

        val spoken =
            when {
                said.isEmpty() || said in ATTACHED_MARKS -> said
                kind == Script.Subscript -> " ${words.subscript(said)} "
                said == "2" -> " ${words.squared} "
                said == "3" -> " ${words.cubed} "
                else -> " ${words.power(said)} "
            }
        val mark = if (kind == Script.Superscript) "^" else "_"

        return Piece(if (nested) (run(mark, line, italic = false) + piece.grouped(line)).text else piece.text, spoken)
    }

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
    private fun rootIndex(): Piece {
        skipWhitespace()
        if (index >= source.length || source[index] != '[') return Piece.Empty

        index++
        return parse(until = ']', style = Script.Superscript)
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

    private fun textArgument(): String {
        skipWhitespace()
        if (index >= source.length || source[index] != '{') return ""

        index++
        var depth = 1
        val text = StringBuilder()

        while (index < source.length) {
            val character = source[index++]

            if (character == '{') {
                depth++
            } else if (character == '}') {
                depth--
                if (depth == 0) break
            }

            text.append(character)
        }

        return text.toString().replace("\\", "")
    }

    private fun command(style: Script): Piece {
        index++
        val start = index
        while (index < source.length && source[index].isLetter()) index++
        val name = source.substring(start, index)

        if (name.isEmpty()) {
            if (index >= source.length) return Piece.Empty
            val character = source[index++]

            return when (character) {
                '!' -> Piece.Empty
                ',', ';', ':', ' ', '\\' -> run(" ", style, italic = false)
                else -> run(character.toString(), style, italic = false)
            }
        }

        return when (name) {
            "text", "mathrm", "textrm", "operatorname", "mbox", "textnormal" -> {
                val words = run(textArgument(), style, italic = false)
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
                val letters = textArgument()
                run(letters.map { DOUBLE_STRUCK[it] ?: it }.joinToString(""), style, italic = false)
            }

            "mathcal", "mathsf", "mathtt", "mathscr" -> {
                argument(style)
            }

            "frac", "dfrac", "tfrac" -> {
                val start = index
                val numerator = argument(style)
                val denominator = argument(style)
                val spoken = " ${words.fraction(numerator.spoken.trim(), denominator.spoken.trim())} "
                val fraction =
                    if (numerator.isShortTerm() && denominator.isShortTerm()) {
                        // A short fraction (1⁄4, GM⁄r) sets its parts small around a fraction slash; nothing in them needs to rise further.
                        index = start
                        val raised = argument(Script.Superscript)
                        val lowered = argument(Script.Subscript)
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
                val rootIndex = rootIndex()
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

            "begin", "end" -> {
                textArgument()
                Piece.Empty
            }

            "left", "right", "big", "Big", "bigl", "bigr", "Bigl", "Bigr", "displaystyle", "textstyle", "limits" -> {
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
                run(SYMBOLS[name] ?: name, style, italic = false)
            }
        }
    }

    private fun run(
        text: String,
        style: Script,
        italic: Boolean,
    ): Piece {
        val span =
            when (style) {
                Script.Normal -> SpanStyle(fontStyle = if (italic) FontStyle.Italic else null)
                Script.Superscript -> scriptStyle(BaselineShift.Superscript, italic)
                Script.Subscript -> scriptStyle(BaselineShift.Subscript, italic)
            }

        return Piece(buildAnnotatedString { withStyle(span) { append(text) } }, SPOKEN_SYMBOLS[text] ?: text)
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
        text.spanStyles.any { it.end == plain.length && it.item.baselineShift.let { shift -> shift != null && shift != SHIFTS[style] } }

    /**
     * Read from the marks the parser set, not the letters: "distance" is one `\text` word, while side-by-side symbols ("RT",
     * "μ₀ε₀") are a product; a power or a subscript ("r²", "v₀") belongs to the symbol before it. Inside an exponent, the
     * exponent's own line is the base, so its "x+1" is still a sum.
     */
    private fun Piece.isSingleTerm(style: Script): Boolean {
        val line = SHIFTS[style]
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

    private fun scriptStyle(
        shift: BaselineShift,
        italic: Boolean,
    ) = SpanStyle(
        fontSize = SCRIPT_SIZE.em,
        baselineShift = shift,
        fontStyle = if (italic) FontStyle.Italic else null,
    )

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
        const val SCRIPT_SIZE = 0.7f

        const val SCRIPT_MARKS = "^_"

        val SHIFTS = mapOf(Script.Superscript to BaselineShift.Superscript, Script.Subscript to BaselineShift.Subscript)

        val RELATIONS =
            setOf(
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

        val BINARY_OPERATORS = setOf("+", "\u2212", "×", "÷", "·", "±", "∓", "∪", "∩", "∗", "⋆")

        /** Marks an exponent attaches to its base, said as themselves ("90°", "f′"). */
        val ATTACHED_MARKS = setOf("°", "′", "″", "∗", "*")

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
                "circ" to "°",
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
