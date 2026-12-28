package com.zoonk.android.feature.brands

import com.zoonk.api.models.BrandCourse
import com.zoonk.api.models.BrandTopic
import java.text.BreakIterator
import java.text.Normalizer
import java.util.Locale
import java.util.UUID
import kotlin.math.ln
import kotlin.math.max

/*
 * Main's `find-courses.ts`: a company's topics, and finding its courses as someone types, with nothing asked of the server.
 */

/** A topic a company's courses can be narrowed to. */
internal sealed interface CourseTopic {
    /** How to use what the company sells, in order, which every company has without naming it. */
    data object Start : CourseTopic

    data class Named(
        val id: UUID,
        val name: String,
    ) : CourseTopic
}

/** Fewer courses than this are all on screen at once, so topics would only be one more thing to read. */
private const val COURSES_WITH_TOPICS = 8

internal fun courseTopics(
    courses: List<BrandCourse>,
    topics: List<BrandTopic>,
): List<CourseTopic> {
    if (courses.size < COURSES_WITH_TOPICS) return emptyList()
    val named = topics.filter { topic -> courses.any { it.topicId == topic.id } }.map { CourseTopic.Named(it.id, it.name) }
    return if (courses.any { it.isHowTo }) listOf(CourseTopic.Start) + named else named
}

/** The topic whose address on the web ends with [slug], which is its name's letters and digits; null for one that's gone. */
internal fun List<CourseTopic>.at(slug: String): CourseTopic? =
    find {
        when (it) {
            CourseTopic.Start -> slug == START_SLUG
            is CourseTopic.Named -> fold(it.name).filter(Char::isLetterOrDigit) == fold(slug).filter(Char::isLetterOrDigit)
        }
    }

private const val START_SLUG = "start"

/** What the open [topic] lists, in the page's order; every course for null. */
internal fun List<BrandCourse>.inTopic(topic: CourseTopic?): List<BrandCourse> =
    when (topic) {
        null -> this
        CourseTopic.Start -> filter { it.isHowTo }
        is CourseTopic.Named -> filter { it.topicId == topic.id }
    }

/** The how-to courses in order, one product after another, each with its place among its product's. */
internal fun List<BrandCourse>.numbered(): List<ListedCourse> {
    val products = distinctBy { it.product.id }.size
    val places = HashMap<UUID, Int>()
    return map { course ->
        val step = places.merge(course.product.id, 1, Int::plus)
        ListedCourse(course, group = course.product.name.takeIf { products > 1 }, step = step)
    }
}

/** A company's courses, each with every word it can be found by: what it's called, says, is about and teaches. */
internal class CourseIndex(
    courses: List<BrandCourse>,
    topics: List<BrandTopic>,
    private val locale: Locale,
) {
    private class Entry(
        val course: BrandCourse,
        val words: Set<String>,
    )

    private val entries =
        courses.map { course ->
            val topic = topics.find { it.id == course.topicId }?.name.orEmpty()
            val said = listOf(course.title, course.line, topic, course.product.name) + course.lessons
            Entry(course, words(said.joinToString("\n")).toSet())
        }

    private class Found(
        val ids: Set<UUID>,
        val isRare: Boolean,
        val weight: Double,
    )

    /**
     * The courses about what someone typed, the closest first. A sentence is full of words any course has ("a", "for",
     * "my"), so each word counts by how few courses have it, and a course shows only with one of the rare ones, or with all
     * of them.
     */
    fun find(typed: String): List<BrandCourse> {
        val asked = words(typed).distinct()
        val found =
            asked.mapIndexed { place, word ->
                val isFinished = place < asked.lastIndex
                val ids = entries.filter { entry -> entry.words.any { isSameWord(word, it, isFinished) } }.map { it.course.id }
                Found(
                    ids = ids.toSet(),
                    isRare = ids.size <= max(3.0, entries.size / 3.0),
                    weight = ln(1 + entries.size / max(ids.size, 1).toDouble()),
                )
            }
        val scored =
            entries.mapNotNull { entry ->
                val hits = found.filter { entry.course.id in it.ids }
                val score = hits.sumOf { it.weight }
                val isAbout = hits.size == asked.size || hits.any { it.isRare }
                (entry.course to score).takeIf { isAbout && score > 0 }
            }
        val best = scored.maxOfOrNull { it.second } ?: return emptyList()
        return scored.filter { it.second >= best / 2 }.sortedByDescending { it.second }.map { it.first }
    }

    private fun words(text: String): List<String> {
        val folded = fold(text)
        val breaks = BreakIterator.getWordInstance(locale).apply { setText(folded) }
        return generateSequence(breaks.first() to breaks.next()) { (_, end) -> end to breaks.next() }
            .takeWhile { (_, end) -> end != BreakIterator.DONE }
            .map { (start, end) -> folded.substring(start, end) }
            .filter { it.any(Char::isLetterOrDigit) }
            .toList()
    }
}

/**
 * "pri" finds "price" while it's typed, and "cakes" finds "cake". A short word that's finished, such as "or", finds only
 * itself, never the start of "order".
 */
private fun isSameWord(
    typed: String,
    written: String,
    isFinished: Boolean,
): Boolean =
    if (isFinished && typed.length < SHORTEST_STEM) {
        written == typed
    } else {
        written.startsWith(typed) || (written.length >= SHORTEST_STEM && typed.startsWith(written))
    }

private fun fold(text: String): String =
    Normalizer
        .normalize(text, Normalizer.Form.NFD)
        .replace(COMBINING_ACCENTS, "")
        .lowercase(Locale.ROOT)
        .trim()

private const val SHORTEST_STEM = 4
private val COMBINING_ACCENTS = Regex("[\\u0300-\\u036f]")
