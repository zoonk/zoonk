package com.zoonk.schools.tests

import com.zoonk.api.ApiJson
import com.zoonk.schools.api.models.SeePileOutput
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.UUID

private const val SPARE = 10_000

private fun idOf(name: String) = UUID.nameUUIDFromBytes(name.toByteArray()).toString()

/** Three questions with circles and six to write fill a page, and the last question is alone on the second. */
private val QUESTIONS = listOf("q1", "q2", "q3", "w1", "w2", "w3", "w4", "w5", "w6", "q4")

private val NAMES = listOf("ana", "bo", "cy")

private fun pile(rowsRead: Map<Int, List<Int>> = emptyMap()): SeePileOutput {
    val rows =
        QUESTIONS.joinToString {
            val hasCircles = it.startsWith("q")
            """{"choices":${if (hasCircles) 4 else 0},"boxHeight":${if (hasCircles) null else 42},"questionId":"${idOf(
                it,
            )}","right":${if (hasCircles) 1 else null}}"""
        }
    val sheets =
        (NAMES + null).mapIndexed { index, name ->
            val number = if (name == null) SPARE else index + 1
            val owner = name?.let { "\"${idOf(it)}\"" }
            """{"enrollmentId":$owner,"number":$number,"rowsRead":${rowsRead[number].orEmpty()},"variant":"A"}"""
        }
    val students =
        NAMES.map {
            """{"enrollmentId":"${idOf(
                it,
            )}","personId":"${idOf("person-$it")}","name":{"full":"$it Full","initials":"${it[0]}","kept":"$it","short":"$it"}}"""
        }
    return ApiJson.decodeFromString(
        """{"className":"6A","isFirst":false,"layouts":{"A":[$rows]},"number":1,"paper":"a4","schoolId":"${idOf("school")}",
        "seenBy":"${idOf("teacher")}","sheets":$sheets,"students":$students}""",
    )
}

/** The web's own cases (`apps/schools/src/lib/tests/pile-book.test.ts`), so a pile goes to the same students on both. */
class PileBookTest {
    /** A page as the camera settled it, every circle on the right one, or with nothing on it. */
    private fun pageOf(
        sheet: Int,
        page: Int,
        isEmpty: Boolean = false,
    ): Settled {
        val numbers = if (page == 1) listOf(1, 2, 3) else listOf(10)
        return Settled(PageRead(sheet, page, "A", numbers.associateWith { 1.takeUnless { isEmpty } }, emptyMap(), null), emptyList())
    }

    private fun bookOf(vararg rowsRead: Pair<Int, List<Int>>) = PileBook(PilePaper(pile(rowsRead.toMap())))

    private fun nameOf(enrollmentId: String) = NAMES.first { idOf(it) == enrollmentId }

    private fun Step.says() = saved.map { "${nameOf(it.enrollmentId)} ${it.read.page}" }

    /** The pages in the order they're held up, with what each sent to the school. */
    private fun PileBook.readAll(vararg pages: Settled): Pair<PileBook, List<String>> =
        pages.fold(this to emptyList()) { (book, saved), page -> book.take(page).let { it.book to saved + it.says() } }

    private fun PileBook.missing() = listMissing().map { it.student.name.short to it.pages }

    @Test
    fun `puts pages in any order with their student, and says which one never came`() {
        val (book, saved) = bookOf().readAll(pageOf(2, 2), pageOf(1, 1), pageOf(3, 1), pageOf(1, 2))
        assertEquals(listOf("bo 2", "ana 1", "cy 1", "ana 2"), saved)
        assertEquals(listOf("bo" to listOf(1), "cy" to listOf(2)), book.missing())
        val count = book.count()
        assertEquals(Triple(1, 3, 0), Triple(count.count, count.of, count.unread.size))

        val last = book.take(pageOf(2, 1)).shown!!
        assertEquals(Triple(2, 2, 4 to 4), Triple(last.pagesRead, last.pagesOf, last.score))
    }

    @Test
    fun `goes on another day from the pages the school has, and reads none of them twice`() {
        val book = bookOf(1 to (1..9).toList())
        assertEquals(listOf("ana" to listOf(2)), book.missing())

        val again = book.take(pageOf(1, 1))
        assertEquals(emptyList<String>() to true, again.says() to again.shown?.isAgain)

        // Its points aren't all known here, so it says none.
        val second = book.take(pageOf(1, 2))
        assertEquals(listOf("ana 2") to 2, second.says() to second.shown?.pagesRead)
        assertNull(second.shown?.score)
    }

    @Test
    fun `keeps an empty page for the rest of its sheet, and asks only when all of it is empty`() {
        val (waiting, saved) = bookOf().readAll(pageOf(1, 2, isEmpty = true))
        assertEquals(emptyList<Asked>() to emptyList<String>(), waiting.asked to saved)
        assertEquals(listOf("ana" to listOf(1)), waiting.missing())
        assertEquals(listOf("ana 1", "ana 2"), waiting.readAll(pageOf(1, 1)).second)

        val (book) = waiting.readAll(pageOf(1, 1, isEmpty = true))
        assertTrue(book.asked.single().isBlank)
        assertEquals(listOf("ana 1", "ana 2"), book.answerAsked { it.copy(isBlank = false) }.says())
    }

    @Test
    fun `asks once whose a sheet with no name is, and asks again about the sheet with that student's name`() {
        val (book) = bookOf().readAll(pageOf(SPARE, 1), pageOf(SPARE, 2))
        val named = book.answerAsked { it.copy(enrollmentId = idOf("ana")) }
        assertEquals(listOf("ana 1", "ana 2"), named.says())

        // Somebody wrote on Ana's own sheet, and it wasn't Ana.
        val asked =
            named.book
                .readAll(pageOf(1, 1))
                .first.asked
        assertEquals(listOf(1), asked.map { it.read.sheet })
        assertEquals(
            listOf("bo", "cy"),
            named.book
                .count()
                .unread
                .map { it.name.short },
        )
    }

    @Test
    fun `reads again a sheet the school turned down`() {
        val (book) = bookOf().readAll(pageOf(1, 1), pageOf(1, 2))
        assertEquals(listOf("ana 1"), book.putBack(1).readAll(pageOf(1, 1)).second)
    }

    @Test
    fun `a phone that restarted with no signal goes on from the pages it still has to send`() {
        val pile = pile()
        val steps = listOf(pageOf(1, 1), pageOf(1, 2)).runningFold(Step(PileBook(PilePaper(pile)))) { step, page -> step.book.take(page) }
        val named =
            steps
                .last()
                .book
                .take(pageOf(SPARE, 1))
                .book
                .answerAsked { it.copy(enrollmentId = idOf("bo")) }
        val onPhone = (steps + named).flatMap { it.saved }.map { it.toSend(idOf("test"), pile) }

        val book = PileBook(PilePaper(pile.with(onPhone)))
        assertEquals(1, book.count().count)
        assertEquals(emptyList<String>(), book.readAll(pageOf(1, 1), pageOf(1, 2), pageOf(SPARE, 1)).second)
        assertEquals(listOf("bo 2"), book.readAll(pageOf(SPARE, 2)).second)
        assertEquals(
            listOf(2),
            book
                .readAll(pageOf(2, 1))
                .first.asked
                .map { it.read.sheet },
        )
    }
}
