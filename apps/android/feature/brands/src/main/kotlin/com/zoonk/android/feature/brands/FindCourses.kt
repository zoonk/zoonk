package com.zoonk.android.feature.brands

import com.zoonk.api.models.BrandCourse
import com.zoonk.api.models.BrandTopic
import java.text.BreakIterator
import java.text.Normalizer
import java.util.Locale
import java.util.UUID
import kotlin.math.ln
import kotlin.math.max
import kotlin.math.min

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
        /** The last part of its address on the web: its name, numbered where two read alike. */
        val slug: String,
    ) : CourseTopic
}

/** Fewer courses than this are all on screen at once, so topics would only be one more thing to read. */
private const val COURSES_WITH_TOPICS = 8

internal fun courseTopics(
    courses: List<BrandCourse>,
    topics: List<BrandTopic>,
): List<CourseTopic> {
    if (courses.size < COURSES_WITH_TOPICS) return emptyList()
    val hasStart = courses.any { it.isHowTo }
    val taken = mutableSetOf<String>()
    if (hasStart) taken += START_SLUG
    val named =
        topics.filter { topic -> courses.any { it.topicId == topic.id } }.map { topic ->
            val base = slugOf(topic.name).ifEmpty { topic.id.toString() }
            val slug = generateSequence(1, Int::inc).map { if (it == 1) base else "$base-$it" }.first(taken::add)
            CourseTopic.Named(topic.id, topic.name, slug)
        }
    return if (hasStart) listOf(CourseTopic.Start) + named else named
}

/** The topic whose address on the web ends with [slug]; null for one that's gone. */
internal fun List<CourseTopic>.at(slug: String): CourseTopic? =
    find {
        when (it) {
            CourseTopic.Start -> slug == START_SLUG
            is CourseTopic.Named -> slug == it.slug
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
        val title: List<String>,
        val words: Set<String>,
    )

    private val fillers = FILLER_WORDS[locale.language].orEmpty()

    private val entries =
        courses.map { course ->
            val topic = topics.find { it.id == course.topicId }?.name.orEmpty()
            val about = listOf(course.title, course.line, topic, course.product.name) + course.lessons
            Entry(course, words(course.title), words(about.joinToString("\n")).toSet())
        }

    /**
     * The courses about what someone typed, the closest first. Each word counts by how few courses have it, so what every
     * course of a page is about still finds them, under one that answers the rest too.
     */
    fun find(typed: String): List<BrandCourse> {
        val asked = tellingWords(typed).distinct()
        val scores = DoubleArray(entries.size)
        asked.forEachIndexed { place, word ->
            val isFinished = place < asked.lastIndex
            val isFound = entries.map { entry -> entry.words.any { isSameWord(word, it, isFinished) } }
            val weight = ln(1 + entries.size / max(isFound.count { it }, 1).toDouble())
            entries.forEachIndexed { index, entry ->
                scores[index] +=
                    when {
                        entry.title.any { isSameWord(word, it, isFinished) } -> weight * TITLE_WEIGHT
                        isFound[index] -> weight
                        else -> 0.0
                    }
            }
        }
        val best = scores.maxOrNull()?.takeIf { it > 0 } ?: return emptyList()
        return entries.indices
            .filter { scores[it] >= best / 2 }
            .sortedByDescending { scores[it] }
            .map { entries[it].course }
    }

    /** The words of a sentence that say what it's about, or all of them when none does. */
    private fun tellingWords(text: String): List<String> {
        val words = words(text)
        return words.filter { it !in fillers }.ifEmpty { words }
    }

    /**
     * "pri" finds "price" while it's typed, "cakes" finds "cake", and "cartões" finds "cartão". A short word that's finished,
     * such as "sol", finds only itself, never the start of "solution". A filler is found only as it's written, so "aftercare"
     * isn't in every course that says "after".
     */
    private fun isSameWord(
        typed: String,
        written: String,
        isFinished: Boolean,
    ): Boolean {
        if (written == typed || written in fillers) return written == typed
        if (!isFinished && written.startsWith(typed)) return true
        val stem = if (Character.UnicodeScript.of(typed.codePointAt(0)) == Character.UnicodeScript.HANGUL) HANGUL_STEM else LETTERS_STEM
        val shared = typed.commonPrefixWith(written).length
        return shared >= stem.shortest && shared >= min(typed.length, written.length) * stem.share
    }

    private fun words(text: String): List<String> {
        val folded = joinSymbols(fold(text))
        val breaks = BreakIterator.getWordInstance(locale).apply { setText(folded) }
        return generateSequence(breaks.first() to breaks.next()) { (_, end) -> end to breaks.next() }
            .takeWhile { (_, end) -> end != BreakIterator.DONE }
            .map { (start, end) -> folded.substring(start, end) }
            .filter { it.any(Char::isLetterOrDigit) }
            .toList()
    }
}

/**
 * How much of two words has to start them both alike for them to be one word's forms: a few letters, and most of the shorter
 * one. A Korean syllable says more, and what a noun does is written onto it.
 */
private class Stem(
    val shortest: Int,
    val share: Double,
)

private val LETTERS_STEM = Stem(shortest = 4, share = 0.65)
private val HANGUL_STEM = Stem(shortest = 2, share = 0.5)

/** What a course is called says more of what it's about than anything else it holds. */
private const val TITLE_WEIGHT = 2

/** "C++" and "C#" are one word each, and neither is "C". */
private fun joinSymbols(text: String): String = text.replace(SYMBOLS) { it.value.replace("+", "plus").replace("#", "sharp") }

private val SYMBOLS = Regex("(?<=[\\p{L}\\p{N}])[#+]+(?![\\p{L}\\p{N}])")

/** Main's `toSlug`. */
private fun slugOf(name: String): String =
    withoutAccents(name.trim())
        .replace(Regex("(^|\\s)\\.(?=\\p{L})"), "$1dot ")
        .replace("+", " plus ")
        .replace(Regex("(?<=[\\p{L}\\p{N}])#"), " sharp ")
        .lowercase(Locale.ROOT)
        .replace(Regex("[^\\p{L}\\p{N}\\p{M}\\s-]"), "")
        .replace(Regex("[\\s-]+"), "-")
        .take(SLUG_LENGTH)
        .removePrefix("-")
        .removeSuffix("-")

private const val SLUG_LENGTH = 50

private fun fold(text: String): String = withoutAccents(text).lowercase(Locale.ROOT)

/** Whole again after, so "が" and "한" stay one letter each. */
private fun withoutAccents(text: String): String =
    Normalizer.normalize(Normalizer.normalize(text, Normalizer.Form.NFD).replace(COMBINING_ACCENTS, ""), Normalizer.Form.NFC)

private val COMBINING_ACCENTS = Regex("[\\u0300-\\u036f]")
