package com.zoonk.android.feature.activities

import com.zoonk.android.ui.code.SPACE_CHARS
import kotlin.math.E
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.acos
import kotlin.math.asin
import kotlin.math.atan
import kotlin.math.cbrt
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.floor
import kotlin.math.ln
import kotlin.math.log10
import kotlin.math.log2
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sign
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.math.tan

/**
 * Core's safe formula evaluator (`expression/evaluate-expression.ts`): numbers, + - * / ^, unary
 * signs, parentheses, `pi`, `e`, its functions and the given variables. Null where core fails.
 */
object ActivityExpression {
    private const val MAX_LENGTH = 300
    private const val MAX_DEPTH = 32
    private const val MAX_ROUND_DIGITS = 10
    private const val HALF_TURN_DEGREES = 180.0

    /**
     * Core's `withoutRoundingError`: no double is exactly 0.1 or π, so (0.1 + 0.2) − 0.3 leaves 5.6e-17 and sin(π)
     * 1.2e-16 where the answer is 0. A sum within one unit in the last place of its larger input, or a sine within one
     * of its angle, is within its inputs' rounding, so it can't be told from 0.
     */
    private fun withoutRoundingError(
        value: Double,
        inputSize: Double,
    ): Double = if (abs(value) <= Math.ulp(1.0) * inputSize) 0.0 else value

    /**
     * Core's `MAX_ROUNDED_ANGLE`: past this, the cutoff an angle's rounding allows would keep growing until it zeroed
     * real values, like sin(1e16) ≈ 0.78.
     */
    private const val MAX_ROUNDED_ANGLE = 1e9

    private fun trig(
        value: Double,
        radians: Double,
    ) = withoutRoundingError(value, min(abs(radians), MAX_ROUNDED_ANGLE))

    fun sine(radians: Double) = trig(sin(radians), radians)

    fun cosine(radians: Double) = trig(cos(radians), radians)

    fun tangent(radians: Double) = trig(tan(radians), radians)

    private const val SUPERSCRIPT_DIGITS = "⁰¹²³⁴⁵⁶⁷⁸⁹"

    private val tokenPatterns =
        listOf("Ee", "E", "e", "").associateWith { letters ->
            val exponent = if (letters.isEmpty()) "" else """(?:[$letters][+-]?[0-9]+)?"""
            Regex(
                """([$SPACE_CHARS]+)|((?:[0-9]+\.?[0-9]*|\.[0-9]+)$exponent)|([A-Z_a-z][A-Z_a-z0-9]*)|([(),*+/^-])|([$SUPERSCRIPT_DIGITS]+)|([×·⋅÷−π])|([\s\S])""",
            )
        }

    private val constants = mapOf("e" to E, "pi" to PI)

    private class Function(
        val minArgs: Int,
        val maxArgs: Int,
        val apply: (List<Double>) -> Double,
    )

    private fun unary(apply: (Double) -> Double) = Function(1, 1) { apply(it[0]) }

    private val functions =
        mapOf(
            "abs" to unary(::abs),
            "acos" to unary(::acos),
            "asin" to unary(::asin),
            "atan" to unary(::atan),
            "cbrt" to unary(::cbrt),
            "ceil" to unary(::ceil),
            "cos" to unary { cosine(it) },
            "deg" to unary { it * HALF_TURN_DEGREES / PI },
            "exp" to unary(::exp),
            "floor" to unary(::floor),
            "ln" to unary(::ln),
            "log" to unary(::ln),
            "log10" to unary(::log10),
            "log2" to unary(::log2),
            "log_base" to Function(1, 2, ::logInBase),
            "max" to Function(1, Int.MAX_VALUE) { it.max() },
            "min" to Function(1, Int.MAX_VALUE) { it.min() },
            "rad" to unary { it * PI / HALF_TURN_DEGREES },
            "round" to Function(1, 2, ::roundTo),
            "sign" to unary(Double::sign),
            "sin" to unary { sine(it) },
            "sqrt" to unary(::sqrt),
            "tan" to unary { tangent(it) },
        )

    private sealed interface Node {
        data class Number(
            val value: Double,
        ) : Node

        data class Variable(
            val name: String,
        ) : Node

        data class Negate(
            val argument: Node,
        ) : Node

        data class Binary(
            val left: Node,
            val operator: Char,
            val right: Node,
        ) : Node

        data class Call(
            val function: Function,
            val args: List<Node>,
        ) : Node
    }

    private sealed interface Token {
        val position: Int

        data class Number(
            val value: Double,
            override val position: Int,
        ) : Token

        data class Identifier(
            val name: String,
            override val position: Int,
        ) : Token

        data class Symbol(
            val symbol: Char,
            override val position: Int,
        ) : Token

        data class End(
            override val position: Int,
        ) : Token
    }

    private class Invalid(
        val position: Int = 0,
    ) : Exception()

    private data class Parsed(
        val tree: Node,
        val variables: Set<String>,
    )

    internal sealed interface Reading {
        data class Readable(
            val variables: Set<String>,
        ) : Reading

        data class Error(
            val position: Int,
        ) : Reading
    }

    private val cellName = Regex("[A-Za-z]{1,3}[0-9]+")

    internal fun isSpreadsheetFormula(names: Collection<String>): Boolean = names.isNotEmpty() && names.all(cellName::matches)

    internal fun readWritten(
        source: String,
        names: Set<String>,
    ): Reading =
        try {
            Reading.Readable(parse(source, names).variables)
        } catch (error: Invalid) {
            Reading.Error(error.position)
        }

    fun evaluate(
        source: String,
        variables: Map<String, Double> = emptyMap(),
    ): Double? = evaluate(source, variables, names = null)

    internal fun evaluateWritten(
        source: String,
        variables: Map<String, Double>,
        names: Set<String>,
    ): Double? = evaluate(source, variables, names)

    private fun evaluate(
        source: String,
        variables: Map<String, Double>,
        names: Set<String>?,
    ): Double? =
        try {
            val value = evaluate(parse(source, names).tree, variables)
            // Core's +0 for a zero result, since -sin(π) would otherwise read "−0".
            if (value == 0.0) 0.0 else value
        } catch (_: Invalid) {
            null
        }

    private fun parse(
        source: String,
        names: Set<String>?,
    ): Parsed {
        if (source.length > MAX_LENGTH) throw Invalid(MAX_LENGTH)
        val writtenMath = names != null && !isSpreadsheetFormula(names)
        val tokens = tokenize(source, names, writtenMath)
        val parser = Parser(if (names == null) tokens else readWrittenTokens(tokens, names, writtenMath))
        val tree = parser.additive(0)
        val end = parser.peek()
        if (end !is Token.End) throw Invalid(end.position)
        return Parsed(tree, parser.variables)
    }

    private fun tokenize(
        source: String,
        names: Set<String>?,
        writtenMath: Boolean,
    ): List<Token> =
        buildList {
            val exponents = "Ee".filterNot { it.toString() in names.orEmpty() }
            for (match in tokenPatterns.getValue(exponents).findAll(source)) {
                val (_, number, identifier, symbol, superscript, notation, invalid) = match.destructured
                val position = match.range.first
                when {
                    invalid.isNotEmpty() || (!writtenMath && (notation.isNotEmpty() || superscript.isNotEmpty())) -> {
                        throw Invalid(position)
                    }

                    number.isNotEmpty() -> {
                        add(Token.Number(number.toDouble(), position))
                    }

                    identifier.isNotEmpty() -> {
                        add(Token.Identifier(identifier, position))
                    }

                    symbol.isNotEmpty() -> {
                        add(Token.Symbol(symbol.single(), position))
                    }

                    superscript.isNotEmpty() -> {
                        add(Token.Symbol('^', position))
                        add(Token.Number(superscript.map { SUPERSCRIPT_DIGITS.indexOf(it) }.joinToString("").toDouble(), position))
                    }

                    notation.isNotEmpty() -> {
                        addAll(writtenTokens(notation.single(), position))
                    }
                }
            }
            add(Token.End(source.length))
        }

    private fun writtenTokens(
        symbol: Char,
        position: Int,
    ): List<Token> =
        when (symbol) {
            'π' -> listOf(Token.Identifier("pi", position))
            '÷' -> listOf(Token.Symbol('/', position))
            '−' -> listOf(Token.Symbol('-', position))
            else -> listOf(Token.Symbol('*', position))
        }

    private fun resolveName(
        name: String,
        names: Set<String>,
        writtenMath: Boolean,
    ): List<String> {
        if (!writtenMath && name.lowercase() == "log") return listOf("log_base")
        if (name in names || name in constants || name.lowercase() in functions) return listOf(name)
        val sameLetters = names.filter { it.lowercase() == name.lowercase() }
        if (sameLetters.size == 1) return sameLetters
        if (!writtenMath) return listOf(name)

        // Two splits are enough to know this name is ambiguous.
        val splits = mutableMapOf(name.length to listOf(emptyList<String>()))

        fun splitsFrom(start: Int): List<List<String>> =
            splits.getOrPut(start) {
                names
                    .asSequence()
                    .filter { it.isNotEmpty() && name.startsWith(it, start) }
                    .flatMap { part -> splitsFrom(start + part.length).map { listOf(part) + it } }
                    .take(2)
                    .toList()
            }
        return splitsFrom(0).singleOrNull() ?: listOf(name)
    }

    private fun readWrittenTokens(
        tokens: List<Token>,
        names: Set<String>,
        writtenMath: Boolean,
    ): List<Token> {
        val resolved =
            tokens.flatMap { token ->
                if (token is Token.Identifier) resolveName(token.name, names, writtenMath).map { token.copy(name = it) } else listOf(token)
            }

        if (!writtenMath) return resolved

        return buildList {
            resolved.forEachIndexed { index, token ->
                add(token)
                val next = resolved.getOrNull(index + 1) ?: return@forEachIndexed
                val opensGroup = (next as? Token.Symbol)?.symbol == '('
                val startsFactor = next is Token.Identifier || opensGroup
                val endsFactor =
                    when (token) {
                        is Token.Identifier -> !(opensGroup && token.name.lowercase() in functions)
                        is Token.Number -> true
                        is Token.Symbol -> token.symbol == ')'
                        is Token.End -> false
                    }
                if (startsFactor && endsFactor) add(Token.Symbol('*', next.position))
            }
        }
    }

    private class Parser(
        private val tokens: List<Token>,
    ) {
        private var index = 0

        val variables = sortedSetOf<String>()

        fun peek(): Token = tokens[index]

        private fun isSymbol(symbol: Char) = (peek() as? Token.Symbol)?.symbol == symbol

        private fun expect(symbol: Char) {
            if (!isSymbol(symbol)) throw Invalid(peek().position)
            index++
        }

        fun additive(depth: Int): Node = binaryTail(multiplicative(depth), setOf('+', '-')) { multiplicative(depth) }

        private fun multiplicative(depth: Int): Node = binaryTail(unary(depth), setOf('*', '/')) { unary(depth) }

        private fun binaryTail(
            first: Node,
            operators: Set<Char>,
            next: () -> Node,
        ): Node {
            var left = first
            while (true) {
                val operator = (peek() as? Token.Symbol)?.symbol?.takeIf { it in operators } ?: return left
                index++
                left = Node.Binary(left, operator, next())
            }
        }

        private fun unary(depth: Int): Node {
            if (depth > MAX_DEPTH) throw Invalid(peek().position)
            return when {
                isSymbol('+') -> {
                    index++
                    unary(depth + 1)
                }

                isSymbol('-') -> {
                    index++
                    Node.Negate(unary(depth + 1))
                }

                else -> {
                    power(depth)
                }
            }
        }

        private fun power(depth: Int): Node {
            val base = primary(depth)
            if (!isSymbol('^')) return base
            index++
            return Node.Binary(base, '^', unary(depth + 1))
        }

        private fun primary(depth: Int): Node =
            when (val token = peek()) {
                is Token.Number -> {
                    index++
                    Node.Number(token.value)
                }

                is Token.Identifier -> {
                    identifier(token, depth)
                }

                is Token.Symbol -> {
                    if (token.symbol != '(') throw Invalid(token.position)
                    index++
                    additive(depth + 1).also { expect(')') }
                }

                is Token.End -> {
                    throw Invalid(token.position)
                }
            }

        private fun identifier(
            token: Token.Identifier,
            depth: Int,
        ): Node {
            index++
            val name = token.name
            val function = functions[name.lowercase()]
            if (!isSymbol('(')) {
                if (function != null) throw Invalid(token.position)
                constants[name]?.let { return Node.Number(it) }
                variables += name
                return Node.Variable(name)
            }
            if (function == null) throw Invalid(peek().position)
            index++
            val args = mutableListOf<Node>()
            if (isSymbol(')')) {
                index++
            } else {
                while (true) {
                    args += additive(depth + 1)
                    if (isSymbol(',')) {
                        index++
                    } else {
                        expect(')')
                        break
                    }
                }
            }
            if (args.size !in function.minArgs..function.maxArgs) throw Invalid(token.position)
            return Node.Call(function, args)
        }
    }

    private fun evaluate(
        node: Node,
        variables: Map<String, Double>,
    ): Double {
        val value =
            when (node) {
                is Node.Number -> node.value
                is Node.Variable -> variables[node.name] ?: throw Invalid()
                is Node.Negate -> -evaluate(node.argument, variables)
                is Node.Call -> node.function.apply(node.args.map { evaluate(it, variables) })
                is Node.Binary -> applyOperator(node.operator, evaluate(node.left, variables), evaluate(node.right, variables))
            }
        if (!value.isFinite()) throw Invalid()
        return value
    }

    private fun applyOperator(
        operator: Char,
        left: Double,
        right: Double,
    ): Double =
        when (operator) {
            '+' -> withoutRoundingError(left + right, max(abs(left), abs(right)))
            '-' -> withoutRoundingError(left - right, max(abs(left), abs(right)))
            '*' -> left * right
            '/' -> left / right
            else -> left.pow(right)
        }

    private fun logInBase(args: List<Double>): Double {
        val base = args.getOrElse(1) { 10.0 }
        if (base <= 0) return Double.NaN
        return if (base == 10.0) log10(args[0]) else ln(args[0]) / ln(base)
    }

    private fun roundTo(args: List<Double>): Double {
        val digits = args.getOrElse(1) { 0.0 }
        if (digits != floor(digits) || digits < 0 || digits > MAX_ROUND_DIGITS) return Double.NaN
        val factor = 10.0.pow(digits)
        return jsRound(args[0] * factor) / factor
    }
}

/** JavaScript's `Math.round`: halves go up, so -2.5 rounds to -2. */
internal fun jsRound(value: Double): Double {
    if (!value.isFinite()) return value
    val whole = floor(value)
    return if (value - whole >= 0.5) whole + 1 else whole
}
