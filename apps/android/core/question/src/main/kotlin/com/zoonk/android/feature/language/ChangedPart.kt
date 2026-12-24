package com.zoonk.android.feature.language

import java.text.BreakIterator

data class ChangedPart(
    val text: String,
    val changed: Boolean,
)

/** Main's `getChangedWords`: each side's runs, the answer's first. */
fun changedWords(
    answer: String,
    correct: String,
): Pair<List<ChangedPart>, List<ChangedPart>> {
    val byCharacter = answer.none(Char::isWhitespace) && correct.none(Char::isWhitespace)
    val answerTokens = tokens(answer, byCharacter)
    val correctTokens = tokens(correct, byCharacter)
    val (answerChanged, correctChanged) =
        markChanged(answerTokens.filterNot(::isSpace), correctTokens.filterNot(::isSpace))

    return parts(answerTokens, answerChanged) to parts(correctTokens, correctChanged)
}

private fun isSpace(token: String) = token.isNotEmpty() && token.all(Char::isWhitespace)

private fun tokens(
    text: String,
    byCharacter: Boolean,
): List<String> = if (byCharacter) characters(text) else Regex("\\s+|\\S+").findAll(text).map { it.value }.toList()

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

/**
 * On a tie the correct side's word counts as the change first, so a word that moved is marked on both lines, as 了 in
 * 我吃饭了 against 我吃了饭.
 */
private fun markChanged(
    answer: List<String>,
    correct: List<String>,
): Pair<BooleanArray, BooleanArray> {
    val common = Array(answer.size + 1) { IntArray(correct.size + 1) }
    for (i in answer.indices.reversed()) {
        for (j in correct.indices.reversed()) {
            common[i][j] = if (answer[i] == correct[j]) common[i + 1][j + 1] + 1 else maxOf(common[i + 1][j], common[i][j + 1])
        }
    }

    val answerChanged = BooleanArray(answer.size) { true }
    val correctChanged = BooleanArray(correct.size) { true }
    var i = 0
    var j = 0
    while (i < answer.size && j < correct.size) {
        when {
            answer[i] == correct[j] -> {
                answerChanged[i] = false
                correctChanged[j] = false
                i += 1
                j += 1
            }

            common[i][j + 1] >= common[i + 1][j] -> {
                j += 1
            }

            else -> {
                i += 1
            }
        }
    }
    return answerChanged to correctChanged
}

/** A space is changed only between two changed words, so a mark never starts or ends on one. */
private fun parts(
    tokens: List<String>,
    wordChanged: BooleanArray,
): List<ChangedPart> {
    var word = -1
    val parts = mutableListOf<ChangedPart>()
    tokens.forEach { token ->
        val changed =
            if (isSpace(token)) {
                wordChanged.getOrElse(word) { false } && wordChanged.getOrElse(word + 1) { false }
            } else {
                word += 1
                wordChanged.getOrElse(word) { false }
            }
        val last = parts.lastOrNull()
        if (last?.changed == changed) parts[parts.lastIndex] = last.copy(text = last.text + token) else parts += ChangedPart(token, changed)
    }
    return parts
}
