package com.zoonk.android.feature.pattern

/** One side of [changedWords]: the words it shares at the start ([before]) and the end ([after]), and its own between. */
internal data class ChangedWords(
    val before: String,
    val changed: String,
    val after: String,
)

/**
 * Where two sentences differ, by whole words: the words they share at the start and at the end stay plain, and what's
 * between is the change, as "live" in "I live here" against "I've lived here". Each side comes back with its own
 * changed words.
 */
internal fun changedWords(
    answer: String,
    correct: String,
): Pair<ChangedWords, ChangedWords> {
    val answerWords = words(answer)
    val correctWords = words(correct)
    val head = shared(answerWords, correctWords)
    val tail = shared(answerWords.drop(head).asReversed(), correctWords.drop(head).asReversed())

    fun split(words: List<String>) =
        ChangedWords(
            before = words.take(head).joinToString(""),
            changed = words.subList(head, words.size - tail).joinToString(""),
            after = words.takeLast(tail).joinToString(""),
        )

    return split(answerWords) to split(correctWords)
}

/** Each word with the spaces after it, so joining them gives the sentence back. */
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

private fun shared(
    one: List<String>,
    other: List<String>,
): Int {
    var count = 0
    while (count < one.size && count < other.size && one[count] == other[count]) count += 1
    return count
}
