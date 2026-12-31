package com.zoonk.android.ui.richtext

private const val UNSPACED_LETTER = "[\\p{script=Han}\\p{script=Hiragana}\\p{script=Katakana}ー々]"
private const val MAX_WORD_LENGTH = 12

private val HAS_SPACES = Regex("\\S\\s+\\S")
private val SHORT_RUN = Regex("(?<!$UNSPACED_LETTER)$UNSPACED_LETTER{2,$MAX_WORD_LENGTH}(?!$UNSPACED_LETTER)")
private val INSIDE_WORD = Regex("(?<=$UNSPACED_LETTER)(?=$UNSPACED_LETTER)")
private const val WORD_JOINER = "\u2060"

/**
 * A beginner's Japanese or Chinese line has spaces between its words, and so has text that quotes one ("こんにちは
 * (konnichiwa)"). A line still breaks inside those words, since both languages allow it anywhere. A run longer than a word
 * is a clause nobody spaced, which has to wrap inside.
 */
fun keepWordsWhole(text: String): String =
    if (HAS_SPACES.containsMatchIn(text)) {
        text.replace(SHORT_RUN) { it.value.replace(INSIDE_WORD, WORD_JOINER) }
    } else {
        text
    }
