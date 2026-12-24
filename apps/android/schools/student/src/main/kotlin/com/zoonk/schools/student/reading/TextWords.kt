package com.zoonk.schools.student.reading


private val WORD = Regex("\\S*[\\p{L}\\p{N}]\\S*")
private val PARAGRAPHS = Regex("\\n{2,}")

/** One word with what stands around it, and its number in the text: what the schools' side counts as read so far. */
internal data class ReadWord(
    val index: Int,
    val text: String,
)

/** A text's paragraphs, each as its words, counted as the web's `listTextWords` counts them. */
internal fun readParagraphs(text: String): List<List<ReadWord>> {
    var counted = 0
    return text.split(PARAGRAPHS).mapNotNull { paragraph ->
        val starts = WORD.findAll(paragraph).map { it.range.first }.toList()
        starts
            .mapIndexed { place, start ->
                val from = if (place == 0) 0 else start
                val to = starts.getOrElse(place + 1) { paragraph.length }
                ReadWord(counted++, paragraph.substring(from, to))
            }.ifEmpty { null }
    }
}
