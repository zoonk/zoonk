package com.zoonk.android.feature.pattern

import java.text.BreakIterator

/** One side of [changedWords]: the words it shares at the start ([before]) and the end ([after]), and its own between. */
data class ChangedWords(
    val before: String,
    val changed: String,
    val after: String,
)

/**
 * Where two sentences differ, by whole words: the words they share at the start and at the end stay plain, and what's
 * between is the change, as "live" in "I live here" against "I've lived here". Sentences written without spaces
 * (Chinese, Japanese) compare by character instead, as "了" in "我吃饭" against "我吃了饭". Each side comes back with its
 * own changed words.
 */
fun changedWords(
    answer: String,
    correct: String,
): Pair<ChangedWords, ChangedWords> {
    val byCharacter = answer.none(Char::isWhitespace) && correct.none(Char::isWhitespace)
    val answerUnits = units(answer, byCharacter)
    val correctUnits = units(correct, byCharacter)
    val head = shared(answerUnits, correctUnits)
    val tail = shared(answerUnits.drop(head).asReversed(), correctUnits.drop(head).asReversed())

    fun split(units: List<String>) =
        ChangedWords(
            before = units.take(head).joinToString(""),
            changed = units.subList(head, units.size - tail).joinToString(""),
            after = units.takeLast(tail).joinToString(""),
        )

    return split(answerUnits) to split(correctUnits)
}

/** Each word with the spaces after it, or each character as the reader sees one, so joining them gives the sentence back. */
private fun units(
    text: String,
    byCharacter: Boolean,
): List<String> = if (byCharacter) characters(text) else words(text)

private fun words(text: String): List<String> {
    val words = mutableListOf<String>()
    var start = 0
    for (index in 1 until text.length) {
        if (text[index - 1].isWhitespace() && !text[index].isWhitespace()) {
            words += text.substring(start, index)
            start = index
        }
    }
    if (start < text.length) words += text.substring(start)
    return words
}

private fun characters(text: String): List<String> {
    val breaks = BreakIterator.getCharacterInstance().apply { setText(text) }
    val characters = mutableListOf<String>()
    var start = breaks.first()
    var end = breaks.next()
    while (end != BreakIterator.DONE) {
        characters += text.substring(start, end)
        start = end
        end = breaks.next()
    }
    return characters
}

private fun shared(
    one: List<String>,
    other: List<String>,
): Int {
    var count = 0
    while (count < one.size && count < other.size && one[count] == other[count]) count += 1
    return count
}
