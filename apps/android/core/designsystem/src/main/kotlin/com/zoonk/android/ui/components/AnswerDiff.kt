package com.zoonk.android.ui.components

import androidx.compose.runtime.Immutable
import java.text.BreakIterator
import java.text.Normalizer

enum class AnswerDiffKind { Same, Wrong, Right }

@Immutable
data class AnswerDiffPart(
    val kind: AnswerDiffKind,
    val text: String,
)

/** A word apart from the punctuation at its ends. A mark that stands alone, as French writes " !", is its own word. */
private class Token(
    val text: String,
) {
    private val isMark = LEAD.matches(text)
    val lead = if (isMark) "" else LEAD.find(text)?.value.orEmpty()
    val trail = if (isMark) "" else TRAIL.find(text)?.value.orEmpty()
    val core = text.substring(lead.length, text.length - trail.length)
    val key = if (isMark) "" else Normalizer.normalize(core, Normalizer.Form.NFC).lowercase()
}

private val LEAD = Regex("^[\\p{P}\\p{S}]+")
private val TRAIL = Regex("[\\p{P}\\p{S}]+$")
private val SPACES = Regex("\\s+")

/** Past this share of the right sentence changed, the two are different sentences, not one with a slip. */
private const val MOST_OF_IT = 0.6

private fun tokens(text: String): List<Token> =
    text
        .trim()
        .split(SPACES)
        .filter(String::isNotEmpty)
        .map(::Token)

private fun commonLengths(
    said: List<String>,
    right: List<String>,
): Array<IntArray> {
    val lengths = Array(said.size + 1) { IntArray(right.size + 1) }
    for (row in said.indices.reversed()) {
        for (column in right.indices.reversed()) {
            lengths[row][column] =
                if (said[row] == right[column]) {
                    lengths[row + 1][column + 1] + 1
                } else {
                    maxOf(lengths[row + 1][column], lengths[row][column + 1])
                }
        }
    }
    return lengths
}

/** Match the longest sequence in order, keeping the earlier word of the expected answer on a tie. */
fun <T : Any> diffWords(
    said: List<T>,
    right: List<T>,
    key: (T) -> String,
): List<Pair<AnswerDiffKind, T>> {
    val saidKeys = said.map(key)
    val rightKeys = right.map(key)
    val lengths = commonLengths(saidKeys, rightKeys)
    val parts = mutableListOf<Pair<AnswerDiffKind, T>>()
    var row = 0
    var column = 0

    while (row < said.size || column < right.size) {
        val saidToken = said.getOrNull(row)
        val rightToken = right.getOrNull(column)
        val skipsSaid = lengths[minOf(row + 1, said.size)][column] >= lengths[row][minOf(column + 1, right.size)]

        when {
            saidToken != null && rightToken != null && saidKeys[row] == rightKeys[column] -> {
                parts += AnswerDiffKind.Same to rightToken
                row++
                column++
            }

            saidToken != null && (rightToken == null || skipsSaid) -> {
                parts += AnswerDiffKind.Wrong to saidToken
                row++
            }

            rightToken != null -> {
                parts += AnswerDiffKind.Right to rightToken
                column++
            }
        }
    }

    return parts
}

private class Stretch(
    val kind: AnswerDiffKind,
    val text: String,
    val glueBefore: Boolean = false,
    val glueAfter: Boolean = false,
)

/**
 * Words of one kind in a row become one stretch; inside a changed stretch the learner's words come first, then what belongs
 * there, as a correction reads. Punctuation stays out of both: the right sentence's own marks sit against the fix, unstruck.
 */
private fun stretches(
    parts: List<Pair<AnswerDiffKind, Token>>,
    exact: Boolean = false,
): List<Stretch> {
    val runs = mutableListOf<MutableList<Pair<AnswerDiffKind, Token>>>()
    parts.forEach { part ->
        val last = runs.lastOrNull()
        if (last != null && (last.first().first == AnswerDiffKind.Same) == (part.first == AnswerDiffKind.Same)) {
            last += part
        } else {
            runs += mutableListOf(part)
        }
    }

    return runs.flatMap { run ->
        if (run.first().first == AnswerDiffKind.Same) {
            listOf(Stretch(AnswerDiffKind.Same, run.joinToString(" ") { it.second.text }))
        } else {
            val wrong = run.filter { it.first == AnswerDiffKind.Wrong }.map { it.second }
            val right = run.filter { it.first == AnswerDiffKind.Right }.map { it.second }
            if (exact) return@flatMap changedWords(wrong.joinToString(" ") { it.text }, right.joinToString(" ") { it.text })
            val lead = right.firstOrNull()?.lead.orEmpty()
            val trail = right.lastOrNull()?.trail.orEmpty()
            listOfNotNull(
                lead.takeIf(String::isNotEmpty)?.let { Stretch(AnswerDiffKind.Same, it, glueAfter = true) },
                wrong.joinCores()?.let { Stretch(AnswerDiffKind.Wrong, it) },
                right.joinCores()?.let { Stretch(AnswerDiffKind.Right, it) },
                trail.takeIf(String::isNotEmpty)?.let { Stretch(AnswerDiffKind.Same, it, glueBefore = true) },
            )
        }
    }
}

private fun List<Token>.joinCores(): String? {
    if (isEmpty()) return null
    val text = joinToString(" ") { it.text }
    val start = first().lead.length
    val end = text.length - last().trail.length
    return if (start >= end) null else text.substring(start, end)
}

/** Unchanged stretches carry the spaces around them, so a struck word never strikes a space. */
private fun spaced(stretches: List<Stretch>): List<AnswerDiffPart> {
    val parts = mutableListOf<AnswerDiffPart>()
    stretches.forEachIndexed { index, stretch ->
        val previous = stretches.getOrNull(index - 1)
        if (previous != null && !stretch.glueBefore && !previous.glueAfter) parts.addSame(" ")
        if (stretch.kind == AnswerDiffKind.Same) parts.addSame(stretch.text) else parts += AnswerDiffPart(stretch.kind, stretch.text)
    }
    return parts
}

private fun MutableList<AnswerDiffPart>.addSame(text: String) {
    val last = lastOrNull()
    if (last?.kind == AnswerDiffKind.Same) {
        set(lastIndex, last.copy(text = last.text + text))
    } else {
        add(AnswerDiffPart(AnswerDiffKind.Same, text))
    }
}

/**
 * Main's `diffAnswer`: the right sentence with the learner's slips in it, what they wrote that isn't in it, then what belongs
 * there. Null when the two share too little to read as one sentence corrected, or nothing differs but case and punctuation.
 */
fun diffAnswer(
    answer: String,
    correct: String,
): List<AnswerDiffPart>? {
    val said = tokens(answer)
    val right = tokens(correct)
    if (said.isEmpty() || right.isEmpty()) return null

    val parts = diffWords(said, right, Token::key)
    val kept = parts.count { it.first == AnswerDiffKind.Same }
    val changed = parts.any { it.first != AnswerDiffKind.Same }
    if (!changed || kept < right.size * (1 - MOST_OF_IT)) return null

    return narrowUnspaced(spaced(stretches(parts)))
}

/** Lessons ignore case and punctuation, so a fix only of those leaves the word as it reads. */
private fun diffLessonWords(
    answer: String,
    correct: String,
): List<AnswerDiffPart> = narrowUnspaced(spaced(stretches(diffWords(tokens(answer), tokens(correct), Token::key))))

@Immutable
data class AnswerFix(
    val wrong: String,
    val right: String,
)

/** One side of a correction's punctuation is the sentence's own unless the fix changes it. */
private fun isKept(
    wrong: String,
    right: String,
): Boolean = right == wrong || right.isEmpty()

/**
 * The first place [wrong] stands on its own, not as the start of a contraction ("you" in "you're"), or the first at all when
 * it's only ever part of a word.
 */
private fun String.placeOf(
    wrong: String,
    from: Int,
): Int {
    val places = generateSequence(indexOf(wrong, from)) { indexOf(wrong, it + 1) }.takeWhile { it != -1 }
    return places.firstOrNull { !isInsideWord(it) && !isInsideWord(it + wrong.length) && !startsContraction(it + wrong.length) }
        ?: places.firstOrNull()
        ?: -1
}

private fun String.startsContraction(end: Int): Boolean = getOrNull(end) in listOf('\'', '’') && getOrNull(end + 1)?.isLetter() == true

private val WORD_CHARACTER = Regex("[\\p{L}\\p{M}\\p{N}]")

/** Whether the text runs on across [index], inside a word of a script that puts spaces between words. */
private fun String.isInsideWord(index: Int): Boolean {
    if (index <= 0 || index >= length) return false
    val around = listOf(codePointBefore(index), codePointAt(index)).map { String(Character.toChars(it)) }
    return around.all { WORD_CHARACTER.matches(it) && !it.isUnspaced() }
}

/**
 * Main's `placeCorrections`: a checker's corrections placed in the learner's own sentence, each wrong word followed by its fix:
 * a checker may correct a whole phrase, and only the words it changes beyond case and punctuation are struck. The punctuation
 * and spaces at a wrong part's ends stay the sentence's own, outside what is struck, unless the fix changes the punctuation.
 * Null when a part can't be found there in order.
 */
fun placeCorrections(
    answer: String,
    corrections: List<AnswerFix>,
): List<AnswerDiffPart>? {
    val parts = mutableListOf<AnswerDiffPart>()
    var from = 0

    corrections.forEach { correction ->
        val start = if (correction.wrong.isEmpty()) -1 else answer.placeOf(correction.wrong, from)
        if (start == -1) return null
        val written = correction.wrong.trim()
        val before = correction.wrong.takeWhile(Char::isWhitespace)
        val after =
            correction.wrong
                .takeLastWhile(Char::isWhitespace)
                .takeIf { written.isNotEmpty() }
                .orEmpty()
        val wrong = Token(written)
        val right = Token(correction.right.trim())
        val lead = wrong.lead.takeIf { isKept(it, right.lead) }.orEmpty()
        val trail = wrong.trail.takeIf { isKept(it, right.trail) }.orEmpty()
        val fix = (if (lead.isEmpty()) right.lead else "") + right.core + (if (trail.isEmpty()) right.trail else "")

        parts.addSame(answer.substring(from, start) + before + lead)
        diffLessonWords(written.substring(lead.length, written.length - trail.length), fix).forEach { part ->
            if (part.kind == AnswerDiffKind.Same) parts.addSame(part.text) else parts += part
        }
        parts.addSame(trail + after)
        from = start + correction.wrong.length
    }

    parts.addSame(answer.substring(from))
    return parts.filter { it.text.isNotEmpty() }
}

fun diffCorrection(
    quote: String,
    correction: String,
): List<AnswerDiffPart> = narrowUnspaced(spaced(stretches(diffWords(tokens(quote), tokens(correction), Token::text), exact = true)))

private val UNSPACED =
    Regex("[\\p{script=Han}\\p{script=Hiragana}\\p{script=Katakana}\\p{script=Thai}\\p{script=Lao}\\p{script=Khmer}\\p{script=Myanmar}]")

private fun String.isUnspaced() = UNSPACED.containsMatchIn(this) && none(Char::isWhitespace)

private fun String.characters(): List<String> {
    val breaks = BreakIterator.getCharacterInstance().also { it.setText(this) }
    return generateSequence(breaks.first()) { breaks.next().takeIf { it != BreakIterator.DONE } }
        .zipWithNext { start, end -> substring(start, end) }
        .toList()
}

private fun narrowChange(
    wrong: String,
    right: String,
): List<AnswerDiffPart> {
    val from = wrong.characters()
    val to = right.characters()
    val lead = from.zip(to).takeWhile { (a, b) -> a == b }.size
    val trail =
        from
            .drop(lead)
            .asReversed()
            .zip(to.drop(lead).asReversed())
            .takeWhile { (a, b) -> a == b }
            .size
    val struck = from.subList(lead, from.size - trail).joinToString("")
    val fix = to.subList(lead, to.size - trail).joinToString("")
    return listOf(
        AnswerDiffPart(AnswerDiffKind.Same, from.take(lead).joinToString("")),
        AnswerDiffPart(AnswerDiffKind.Wrong, struck),
        AnswerDiffPart(AnswerDiffKind.Same, if (struck.isEmpty() || fix.isEmpty()) "" else " "),
        AnswerDiffPart(AnswerDiffKind.Right, fix),
        AnswerDiffPart(AnswerDiffKind.Same, from.takeLast(trail).joinToString("")),
    )
}

/**
 * A script written without spaces keeps a whole sentence in one word, so a change there narrows to the characters that
 * differ: 私は犬が好きです → 猫 strikes only 犬.
 */
private fun narrowUnspaced(parts: List<AnswerDiffPart>): List<AnswerDiffPart> {
    val narrowed = mutableListOf<AnswerDiffPart>()
    var index = 0
    while (index < parts.size) {
        val part = parts[index]
        val gap = parts.getOrNull(index + 1)?.takeIf { it.kind == AnswerDiffKind.Same && it.text == " " }
        val fix = parts.getOrNull(index + if (gap == null) 1 else 2)
        if (part.kind == AnswerDiffKind.Wrong && fix?.kind == AnswerDiffKind.Right && part.text.isUnspaced() && fix.text.isUnspaced()) {
            narrowChange(part.text, fix.text).forEach { if (it.kind == AnswerDiffKind.Same) narrowed.addSame(it.text) else narrowed += it }
            index += if (gap == null) 2 else 3
        } else {
            if (part.kind == AnswerDiffKind.Same) narrowed.addSame(part.text) else narrowed += part
            index++
        }
    }
    return narrowed.filter { it.text.isNotEmpty() }
}

private fun changedWords(
    wrong: String,
    right: String,
): List<Stretch> {
    val prefix = LEAD.find(wrong.commonPrefixWith(right))?.value.orEmpty()
    val lead = prefix.takeIf { it.length < minOf(wrong.length, right.length) }.orEmpty()
    val suffix = TRAIL.find(wrong.commonSuffixWith(right))?.value.orEmpty()
    val trail = suffix.takeIf { lead.length + it.length < minOf(wrong.length, right.length) }.orEmpty()
    return listOfNotNull(
        lead.takeIf(String::isNotEmpty)?.let { Stretch(AnswerDiffKind.Same, it, glueAfter = true) },
        wrong.removeSurrounding(lead, trail).takeIf(String::isNotEmpty)?.let { Stretch(AnswerDiffKind.Wrong, it) },
        right.removeSurrounding(lead, trail).takeIf(String::isNotEmpty)?.let { Stretch(AnswerDiffKind.Right, it) },
        trail.takeIf(String::isNotEmpty)?.let { Stretch(AnswerDiffKind.Same, it, glueBefore = true) },
    )
}
