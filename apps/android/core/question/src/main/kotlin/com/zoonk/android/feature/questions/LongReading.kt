package com.zoonk.android.feature.questions

/** About where a phone starts folding a set's text, and where an aside gives it half the window. */
fun isLongText(text: String?): Boolean = (text?.length ?: 0) >= LONG_TEXT_CHARACTERS

/** Texts together long enough, or a table or code tall enough, not to fit over their answers. */
fun isLongReading(vararg texts: String?): Boolean {
    val text = texts.filterNotNull().joinToString("\n")
    return isLongText(text) || text.lines().count(String::isNotBlank) >= TALL_TEXT_LINES
}

private const val LONG_TEXT_CHARACTERS = 400
private const val TALL_TEXT_LINES = 8
