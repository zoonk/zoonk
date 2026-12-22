package com.zoonk.android.ui.components

import androidx.compose.runtime.Immutable
import java.text.BreakIterator
import java.util.Locale

@Immutable
data class VerdictReasonText(
    val more: Boolean,
    val reason: String?,
    val quote: String? = null,
)

private const val REASON_LENGTH = 160

private val BLOCK_START = Regex("^(?:[-*+] |\\d+[.)] |#{1,6} |\\||```|>|\\$\\$)")
private val PARAGRAPHS = Regex("\\n\\s*\\n")

private fun isBalanced(text: String): Boolean = listOf("$", "`", "**").all { mark -> (text.split(mark).size - 1) % 2 == 0 }

private fun firstSentence(
    text: String,
    language: String,
): String {
    val trimmed = text.trim()
    val breaks = BreakIterator.getSentenceInstance(Locale.forLanguageTag(language)).apply { setText(trimmed) }
    val end = breaks.next().takeIf { it != BreakIterator.DONE } ?: trimmed.length
    return trimmed.substring(0, end).trim()
}

/**
 * Main's `getVerdictReason`: the feedback when it is one short paragraph, otherwise its first sentence when that stands on its
 * own.
 */
fun verdictReason(
    feedback: String?,
    language: String,
): VerdictReasonText {
    val text = feedback?.trim().orEmpty()
    if (text.isEmpty()) return VerdictReasonText(more = false, reason = null)

    val paragraph = text.split(PARAGRAPHS).first()
    val plain = !BLOCK_START.containsMatchIn(paragraph) && '\n' !in paragraph
    if (!plain) return VerdictReasonText(more = true, reason = null)
    if (paragraph == text && text.length <= REASON_LENGTH) return VerdictReasonText(more = false, reason = text)

    val sentence = firstSentence(paragraph, language)
    return VerdictReasonText(more = true, reason = sentence.takeIf { it.length <= REASON_LENGTH && isBalanced(it) })
}
