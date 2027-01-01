package com.zoonk.android.feature.brands

import com.zoonk.api.models.BrandCourse
import com.zoonk.api.models.BrandCourseProduct
import com.zoonk.api.models.BrandTopic
import com.zoonk.api.models.CompanyCourse
import com.zoonk.api.models.CompanyCourseLesson
import java.text.BreakIterator
import java.text.Normalizer
import java.util.Locale
import java.util.UUID
import kotlin.math.ln
import kotlin.math.max
import kotlin.math.min

/*
 * Main's `find-courses.ts`: a company's topics, and finding what its page teaches as someone types, with nothing asked of the server.
 */

internal sealed interface PageEntry {
    val id: UUID
    val title: String
    val topicId: UUID?
    val product: BrandCourseProduct

    val about: List<String>

    val said: SaidInLesson

    /** The company's own: a course, a lesson by itself or, with a [lesson], one inside the course. */
    data class Company(
        val course: CompanyCourse,
        val lesson: CompanyCourseLesson? = null,
        override val said: SaidInLesson = SaidInLesson.Nothing,
    ) : PageEntry {
        override val id get() = lesson?.id ?: course.id
        override val title get() = lesson?.title ?: course.title
        override val topicId get() = course.topicId
        override val product get() = course.product
        override val about get() = if (lesson == null) course.saidOfItself else listOf(course.title)
    }

    data class Course(
        val course: BrandCourse,
    ) : PageEntry {
        override val id get() = course.id
        override val title get() = course.title
        override val topicId get() = course.topicId
        override val product get() = course.product
        override val about get() = listOf(course.line)
        override val said get() = SaidInLesson.Nothing
    }
}

private val CompanyCourse.saidOfItself get() = listOfNotNull(line, needs)

/** What someone looks through: each course, each lesson in one, and each lesson by itself, with what its screens say. */
internal fun companyEntries(
    courses: List<CompanyCourse>,
    said: Map<UUID, SaidInLesson>,
): List<PageEntry.Company> =
    courses.flatMap { course ->
        val lessons = course.lessons
        if (course.isCourse) {
            val whole = PageEntry.Company(course, said = SaidInLesson(emptySet(), course.saidOfItself, emptySet()))
            listOf(whole) + lessons.map { PageEntry.Company(course, it, said[it.id] ?: SaidInLesson.Nothing) }
        } else {
            listOf(PageEntry.Company(course, said = said[lessons.first().id] ?: SaidInLesson.Nothing))
        }
    }

/** An entry a search found, with what it says about that when its name doesn't. */
internal data class FoundEntry(
    val entry: PageEntry,
    val line: String? = null,
)

internal data class CourseTopic(
    val id: UUID,
    val name: String,
    val slug: String,
)

/** Fewer than this are all on screen at once, so topics and a field would only be more to read. */
internal const val COURSES_WITH_TOPICS = 8

/** Lessons inside a course aren't on the page to be read through, so it takes more of them before someone looks for one. */
internal const val LESSONS_WITH_FINDER = 20

internal fun courseTopics(
    entries: List<PageEntry>,
    topics: List<BrandTopic>,
): List<CourseTopic> {
    if (entries.size < COURSES_WITH_TOPICS) return emptyList()
    val taken = mutableSetOf<String>()
    return topics.filter { topic -> entries.any { it.topicId == topic.id } }.map { topic ->
        val base = slugOf(topic.name).ifEmpty { topic.id.toString() }
        val slug = generateSequence(1, Int::inc).map { if (it == 1) base else "$base-$it" }.first(taken::add)
        CourseTopic(topic.id, topic.name, slug)
    }
}

internal class CourseIndex(
    entries: List<PageEntry>,
    topics: List<BrandTopic>,
    private val locale: Locale,
) {
    private inner class Line(
        val text: String,
    ) {
        val lowercase by lazy(LazyThreadSafetyMode.NONE) { text.lowercase(locale) }
        val words by lazy(LazyThreadSafetyMode.NONE) { words(text) }
    }

    private class Indexed(
        val entry: PageEntry,
        /** Everything it says of itself, for what someone typed word for word. */
        val all: String,
        val title: List<String>,
        val words: Set<String>,
        val said: SaidInLesson,
        val lines: List<Line>,
    )

    private class Asked(
        val word: String,
        val isFinished: Boolean,
    )

    private val fillers = FILLER_WORDS[locale.language].orEmpty()

    private val entries =
        entries.map { entry ->
            val topic = topics.find { it.id == entry.topicId }?.name.orEmpty()
            val about = words((listOf(entry.title, topic, entry.product.name) + entry.about).joinToString("\n"))
            Indexed(entry, toPhrase(about), words(entry.title), about.toSet(), entry.said, entry.said.lines.map(::Line))
        }

    /**
     * What's about the words someone typed, the closest first. Each word counts by how few entries have it, so what all of a
     * page is about still finds it, under one that answers the rest too.
     */
    fun find(typed: String): List<FoundEntry> {
        val telling = tellingWords(typed).distinct()
        val asked = telling.mapIndexed { place, word -> Asked(word, isFinished = place < telling.lastIndex) }
        val scores = DoubleArray(entries.size)
        var whole = 0.0
        asked.forEach { word ->
            val shares = entries.map { it.shareOf(word) }
            val weight = ln(1 + entries.size / max(shares.count { it > 0 }, 1).toDouble())
            whole += weight
            shares.forEachIndexed { index, share -> scores[index] += weight * share }
        }

        val asTyped = words(typed)
        if (asTyped.size > 1) {
            val spoken = typed.trim().lowercase(locale)
            entries.forEachIndexed { index, entry ->
                if (scores[index] > 0) scores[index] += whole * entry.phraseShare(toPhrase(asTyped), spoken)
            }
        }

        val best = scores.maxOrNull()?.takeIf { it > 0 } ?: return emptyList()
        return entries.indices
            .filter { scores[it] >= best / 2 }
            .sortedByDescending { scores[it] }
            .map { FoundEntry(entries[it].entry, entries[it].lineAbout(asked)) }
    }

    private fun Indexed.shareOf(asked: Asked): Double =
        when {
            title.has(asked) -> Share.TITLE
            words.has(asked) || said.words.has(asked, isSaid = true) -> Share.SAID
            said.code.has(asked, isSaid = true) -> Share.CODE
            else -> 0.0
        }

    /** For what it says word for word, of itself or on a screen. */
    private fun Indexed.phraseShare(
        phrase: String,
        spoken: String,
    ): Double =
        when {
            phrase in all -> Share.AS_TYPED
            lines.any { spoken in it.lowercase } -> Share.SAID_AS_TYPED
            else -> 0.0
        }

    /** The screen that says all of it, or else the first that says any. */
    private fun Indexed.lineAbout(asked: List<Asked>): String? {
        val unnamed = asked.filterNot { title.has(it) }
        if (unnamed.isEmpty()) return null
        val line =
            lines.find { line -> unnamed.all { line.words.has(it, isSaid = true) } }
                ?: lines.find { line -> unnamed.any { line.words.has(it, isSaid = true) } }
        return line?.text
    }

    private fun toPhrase(words: List<String>) = words.joinToString(" ", prefix = " ", postfix = " ")

    private fun Iterable<String>.has(
        asked: Asked,
        isSaid: Boolean = false,
    ) = any { isSameWord(asked.word, it, asked.isFinished, isSaid) }

    /** The words of a sentence that say what it's about, or all of them when none does. */
    private fun tellingWords(text: String): List<String> {
        val words = words(text)
        return words.filter { it !in fillers }.ifEmpty { words }
    }

    /**
     * "pri" finds "price" while it's typed, "cakes" finds "cake", and "cartões" finds "cartão". A short word that's finished,
     * such as "sol", finds only itself, never the start of "solution". A filler is found only as it's written, so "aftercare"
     * isn't in every one that says "after".
     */
    private fun isSameWord(
        typed: String,
        written: String,
        isFinished: Boolean,
        isSaid: Boolean,
    ): Boolean {
        if (written == typed) return true
        if (written.first() != typed.first() || written in fillers) return false
        if (!isFinished && written.startsWith(typed)) return true
        val stem = if (Character.UnicodeScript.of(typed.codePointAt(0)) == Character.UnicodeScript.HANGUL) HANGUL_STEM else LETTERS_STEM
        val shared = typed.commonPrefixWith(written).length
        return shared >= stem.shortest &&
            shared >= min(typed.length, written.length) * stem.share &&
            (!isSaid || shared >= max(typed.length, written.length) * SAID_SHARE)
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

/**
 * Screens say many words, so one of theirs has to be most of the longer word too: "speaking" finds "speak", and "preço" never
 * finds "precisa".
 */
private const val SAID_SHARE = 0.6

/** What a lesson is called says more of what it's about than anything else it holds, and its code the least. */
private object Share {
    const val AS_TYPED = 2.0
    const val TITLE = 2.0
    const val SAID = 1.0
    const val SAID_AS_TYPED = 1.0
    const val CODE = 0.25
}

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
