package com.zoonk.schools.student.work

/** Enough to hold what they cut and put back, and no more. */
private const val MOST_KEPT = 20

/** A word or a line is how anyone types. This is a piece somebody would want to know about. */
internal const val LONG_PASTE = 120

private val SPACE = Regex("\\s+")

private fun String.bare() = replace(SPACE, " ").trim()

/**
 * Notes a long paste, once for each save, as the web's `usePasted` does. Moving their own words around isn't one: what was in the
 * text, or was cut out of it since the page opened, is theirs.
 */
internal class PasteWatch {
    private val theirs = ArrayDeque<String>()

    var hasPasted = false
        private set

    /** What the text is now. What they had before a cut is still theirs when it comes back. */
    fun note(text: String) {
        val own = text.bare()
        if (own.length <= LONG_PASTE || own == theirs.lastOrNull()) return
        theirs += own
        if (theirs.size > MOST_KEPT) theirs.removeFirst()
    }

    /** [words] came from the clipboard into [text]. */
    fun paste(
        words: String,
        text: String,
    ) {
        val pasted = words.bare()
        if (pasted.length >= LONG_PASTE && (theirs + text.bare()).none { pasted in it }) hasPasted = true
    }

    /** Once it's saved, so a save that didn't get through still says it next time. */
    fun forget() {
        hasPasted = false
    }
}
