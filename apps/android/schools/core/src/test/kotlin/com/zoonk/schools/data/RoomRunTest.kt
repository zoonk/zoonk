package com.zoonk.schools.data

import com.zoonk.api.ApiJson
import com.zoonk.schools.api.models.RoomToAsk
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Test
import kotlin.time.Instant

private fun room(testId: String? = null): RoomToAsk =
    ApiJson.decodeFromString(
        """{"classId":"c","className":"6A","classSubjectId":"s","day":"2026-12-24","hasProjector":false,"languages":["en"],"offersCards":true,
        "place":"US-OR","seenBy":"t","students":[],"subjects":[],"teams":[],"lessons":[],"skills":[],"topic":null,
        "set":{"sealed":"x","skillId":"k","title":"Ratios"${testId?.let { ",\"testId\":\"$it\"" }.orEmpty()},"questions":[${
            "abcdef".toList().joinToString {
                """{"context":null,"image":null,"visual":null,"id":"$it","isTrueFalse":false,"language":"en","options":["one","two","three"],
                "question":"Which?","level":0,"reason":null,"right":1}"""
            }
        }]}}""",
    )

/** The web's own cases (`apps/schools/src/lib/room/room-run.test.ts`), so a class is counted alike on both. */
class RoomRunTest {
    private fun start(testId: String? = null) = RoomRun.start(room(testId), usesCards = true, nowMillis = 0)

    private fun card(
        id: String,
        choice: Int,
    ) = RoomAnswer("$id$choice", id, choice, Instant.fromEpochMilliseconds(0), isTapped = false)

    private fun tap(
        id: String,
        choice: Int,
    ) = card(id, choice).copy(isTapped = true)

    @Test
    fun `a student changes their mind until the answer is shown, and never after`() {
        val run =
            start()
                .answer(card("ana", 0))
                .answer(card("ana", 1))
                .show()
                .answer(card("ana", 2))
        assertEquals(1, run.current.answers["ana"]?.choice)
    }

    @Test
    fun `what the teacher tapped stays, whatever a card says before or after`() {
        assertEquals(
            tap("bo", 2),
            start()
                .answer(tap("bo", 2))
                .answer(card("bo", 0))
                .current.answers["bo"],
        )
        assertEquals(
            tap("bo", 2),
            start()
                .answer(card("bo", 2))
                .answer(tap("bo", 2))
                .answer(card("bo", 0))
                .current.answers["bo"],
        )
    }

    @Test
    fun `ends after five, and a test after its last question with no answer shown`() {
        val fifth = (1..4).fold(start()) { run, _ -> run.show().next() }
        assertEquals(5 to false, fifth.asked.size to fifth.hasNext)
        assertEquals(true, fifth.show().next().isOver)

        val test = (1..5).fold(start("test")) { run, _ -> run.answer(card("ana", 1)).show() }
        assertEquals("f", test.current.questionId)
        assertFalse(test.current.isShown)
        assertEquals(true, test.show().isOver)
    }

    @Test
    fun `moves each table by the part of it that got it, and leaves out who didn't answer`() {
        val run =
            RoomRun
                .start(room(), usesCards = true, nowMillis = 0, teams = listOf(listOf("ana", "bo"), listOf("cy", "dee", "eli")))
                .answer(card("ana", 1))
                .answer(card("cy", 1))
                .answer(card("dee", 0))
                .show()
        assertEquals(listOf(1.0 / 6, 0.5 / 6), run.places())
    }

    @Test
    fun `a race asks something harder after most got the last one, and easier after few did`() {
        val left = room().set!!.questions.mapIndexed { index, one -> one.copy(level = index.toDouble()) }
        val last = left[2]
        val others = left - last
        assertEquals(listOf(3.0, 1.0, 0.0), listOf(0.7, 0.3, null).map { pickNextInRace(others, last, it)?.level })
    }

    @Test
    fun `splits a class into even tables`() {
        val class26 = List(26) { "$it" }
        val teams = splitTeams(4, class26)
        assertEquals(listOf(7, 6, 7, 6) to class26, teams.map { it.size } to teams.flatten())
    }

    @Test
    fun `counts hands for the class`() {
        val run =
            start()
                .copy(usesCards = false)
                .countHands(1, 12)
                .countHands(2, 3)
                .countHands(1, 11)
        assertEquals(listOf(0, 11, 3), run.current.bars(run.question))
    }
}
