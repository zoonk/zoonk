package com.zoonk.android.feature.brands

import com.zoonk.api.models.CompanyLessonWords

/** What a lesson's screens say, for a search. [code] finds it too, after every lesson that says the same in [words]. */
class SaidInLesson(
    val code: Set<String>,
    val lines: List<String>,
    val words: Set<String>,
) {
    companion object {
        val Nothing = SaidInLesson(emptySet(), emptyList(), emptySet())
    }
}

internal fun CompanyLessonWords.toSaid() = SaidInLesson(code.toWords(), lines.map { it.replace(SPACES, " ") }, words.toWords())

/** A row of a table comes with a few between its cells, which a browser shows as one. */
private val SPACES = Regex("\\s+")

private fun String.toWords() = split(" ").filterTo(mutableSetOf(), String::isNotEmpty)
