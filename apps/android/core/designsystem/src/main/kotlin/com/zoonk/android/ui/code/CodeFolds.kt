package com.zoonk.android.ui.code

/** What a screen shows of a file without anyone scrolling it. */
private const val MOST_OPEN = 18

/** Lines around a part, to know where it goes. */
private const val AROUND = 3

/** Under this, a fold saves less than it takes. */
private const val LEAST_FOLDED = 4

/** The lines of a long file that a screen isn't about, when it says which ones it is (main's `listFolds`). */
internal fun listFolds(
    count: Int,
    marked: List<IntRange>,
): List<IntRange> {
    if (count <= MOST_OPEN || marked.isEmpty()) return emptyList()
    val starts = listOf(0) + marked.map { it.last + AROUND }
    val ends = marked.map { it.first - AROUND } + (count + 1)
    return starts
        .zip(ends) { start, end -> start + 1..<end }
        .filter { it.count() >= LEAST_FOLDED }
}
