package com.zoonk.android.feature.pronunciation

import com.zoonk.android.data.ApiError
import com.zoonk.android.data.MutationResult
import com.zoonk.android.feature.audio.GradeOutcome
import com.zoonk.android.feature.audio.VoiceIssue
import com.zoonk.android.feature.audio.VoiceRecording
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.TaskSegment
import com.zoonk.api.models.PronunciationAnswerGrade
import com.zoonk.api.models.PronunciationGradedPiece
import com.zoonk.api.models.PronunciationRoundResult
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class PronunciationRoundTest {
    private val answered = mutableListOf<String>()
    private val sent = mutableListOf<VoiceRecording>()
    private val finished = mutableListOf<String>()

    private fun round(
        vararg sentences: ReviewSentence,
        grades: List<GradeOutcome<PronunciationAnswerGrade>> = emptyList(),
        finishFails: Int = 0,
    ): PronunciationRound {
        val pending = grades.toMutableList()
        var fails = finishFails
        return PronunciationRound(
            language = "es",
            sentences = sentences.toList(),
            answer = { reviewId, _, recording ->
                answered += reviewId
                sent += recording
                pending.removeAt(0)
            },
            complete = { roundId ->
                finished += roundId
                if (fails-- > 0) MutationResult.Failed(ApiError.Network) else MutationResult.Done<PronunciationRoundResult>(RESULT)
            },
        )
    }

    @Test
    fun aSentenceSaidRightThenTheRoundCountsOnce() =
        runTest {
            val round = round(sentence(1, "a"), grades = listOf(GradeOutcome.Graded(grade(isCorrect = true))))

            round.record(round.attempt, RECORDING)
            assertEquals(mapOf(0 to TaskSegment.Right), round.outcomes)

            round.next()
            assertEquals(RoundStep.Result(RESULT), round.step)
            assertEquals(listOf(sentence(1, "a").id.toString()), answered)
            assertEquals(listOf(round.roundId), finished)
        }

    @Test
    fun tryingAgainStartsTheSentenceOver() =
        runTest {
            val round =
                round(
                    sentence(1, "a"),
                    grades = listOf(GradeOutcome.Graded(grade(isCorrect = false)), GradeOutcome.Graded(grade(isCorrect = true))),
                )

            round.record(round.attempt, RECORDING)
            assertEquals(mapOf(0 to TaskSegment.Wrong), round.outcomes)

            round.tryAgain()
            assertEquals(RoundStep.Sentence(0), round.step)
            assertEquals(emptyMap<Int, TaskSegment>(), round.outcomes)

            round.record(round.attempt, RECORDING)
            assertEquals(mapOf(0 to TaskSegment.Right), round.outcomes)
        }

    @Test
    fun nothingSaidClosesTheRoundWithoutAResult() =
        runTest {
            val round = round(sentence(1, "a"), sentence(2, "b"))

            round.next()
            round.next()

            assertEquals(Unit, round.ended.value)
            assertEquals(RoundStep.Sentence(1), round.step)
            assertEquals(mapOf(0 to TaskSegment.Read, 1 to TaskSegment.Read), round.outcomes)
            assertTrue(finished.isEmpty())
        }

    @Test
    fun aRecordingWithoutWordsOrALimitKeepsTheSentence() =
        runTest {
            val round =
                round(
                    sentence(1, "a"),
                    grades =
                        listOf(
                            GradeOutcome.NoSpeech,
                            GradeOutcome.Limited(Limit.SignUpRequired),
                            GradeOutcome.Failed,
                            GradeOutcome.Obsolete,
                        ),
                )

            round.record(round.attempt, RECORDING)
            assertEquals(RoundStep.Sentence(0), round.step)
            assertEquals(VoiceIssue.NoSpeech, round.issue)

            round.record(round.attempt, RECORDING)
            assertEquals(RoundStep.Sentence(0), round.step)
            assertEquals(VoiceIssue.Limited(Limit.SignUpRequired), round.issue)

            round.record(round.attempt, RECORDING)
            assertEquals(RoundStep.Sentence(0), round.step)
            assertEquals(VoiceIssue.Failed, round.issue)

            round.record(round.attempt, RECORDING)
            assertEquals(RoundStep.Sentence(0), round.step)
            assertEquals(VoiceIssue.Failed, round.issue)
            assertEquals(emptyMap<Int, TaskSegment>(), round.outcomes)
            assertFalse(round.pending)
        }

    @Test
    fun aFailedFinishCanBeRetried() =
        runTest {
            val round = round(sentence(1, "a"), grades = listOf(GradeOutcome.Graded(grade(isCorrect = true))), finishFails = 1)

            round.record(round.attempt, RECORDING)
            round.next()
            assertEquals(1, round.finishFailures)

            round.finish()
            assertEquals(0, round.finishFailures)
            assertEquals(RoundStep.Result(RESULT), round.step)
        }

    @Test
    fun aTakeThatArrivesAfterItsSentenceWasLeftIsDropped() =
        runTest {
            val round = round(sentence(1, "a"), sentence(2, "b"), grades = listOf(GradeOutcome.Graded(grade(isCorrect = true))))

            round.next()
            round.record(0, RECORDING)

            assertEquals(RoundStep.Sentence(1), round.step)
            assertTrue(answered.isEmpty())
        }

    @Test
    fun aTakeThatArrivesOnceTheSentenceHasItsGradeIsDropped() =
        runTest {
            val round =
                round(
                    sentence(1, "a"),
                    grades = listOf(GradeOutcome.Graded(grade(isCorrect = false)), GradeOutcome.Graded(grade(isCorrect = true))),
                )

            round.record(0, RECORDING)
            round.record(0, RECORDING)

            assertEquals(mapOf(0 to TaskSegment.Wrong), round.outcomes)
            assertEquals(1, answered.size)
        }

    @Test
    fun aTakeStoppedBeforeTryAgainNeverAnswersTheNewAttempt() =
        runTest {
            val round =
                round(
                    sentence(1, "a"),
                    grades = listOf(GradeOutcome.Graded(grade(isCorrect = false)), GradeOutcome.Graded(grade(isCorrect = true))),
                )
            val before = round.attempt

            round.record(before, RECORDING)
            round.tryAgain()
            round.record(before, RECORDING)
            assertEquals(RoundStep.Sentence(0), round.step)
            assertEquals(1, answered.size)

            round.record(round.attempt, RECORDING)
            assertEquals(mapOf(0 to TaskSegment.Right), round.outcomes)
        }

    @Test
    fun aTakeSaysHowLongTheMicrophoneTookToStart() =
        runTest {
            val round = round(sentence(1, "a"), grades = listOf(GradeOutcome.Graded(grade(isCorrect = true))))

            round.record(round.attempt, RECORDING)

            assertEquals(listOf(900L), sent.map { it.micStartupMs })
        }

    @Test
    fun eachTakeSendsItsOwnAttempt() =
        runTest {
            val round =
                round(
                    sentence(1, "a"),
                    grades =
                        listOf(
                            GradeOutcome.MissedStart,
                            GradeOutcome.Graded(grade(isCorrect = false)),
                            GradeOutcome.Graded(grade(isCorrect = true)),
                        ),
                )
            val takes = List(3) { VoiceRecording(byteArrayOf(1), 800, micStartupMs = 900) }

            round.record(round.attempt, takes[0])
            round.record(round.attempt, takes[1])
            round.tryAgain()
            round.record(round.attempt, takes[2])

            assertEquals(takes.map { it.attemptId }, sent.map { it.attemptId })
            assertEquals(3, sent.map { it.attemptId }.distinct().size)
        }

    @Test
    fun afterAMissedStartTheSentenceIsGradedAsHeardAndTheNextOneIsMeasuredAgain() =
        runTest {
            val round =
                round(
                    sentence(1, "a"),
                    sentence(2, "b"),
                    grades =
                        listOf(
                            GradeOutcome.MissedStart,
                            GradeOutcome.Graded(grade(isCorrect = true)),
                            GradeOutcome.Graded(grade(isCorrect = true)),
                        ),
                )

            round.record(round.attempt, RECORDING)
            assertEquals(VoiceIssue.MissedStart, round.issue)
            assertEquals(RoundStep.Sentence(0), round.step)

            round.record(round.attempt, RECORDING)
            round.next()
            round.record(round.attempt, RECORDING)

            assertEquals(listOf(900L, null, 900L), sent.map { it.micStartupMs })
        }

    @Test
    fun theVerdictNamesTheFirstTimeTheWordWasntHeardRight() {
        val twice = sentence(1, "mia", "mia e mia")

        assertNull(grade(isCorrect = true, of = twice).firstMiss())
        assertEquals("Livia", grade(isCorrect = false, heard = "Livia", of = twice).firstMiss()?.heard)
        assertEquals(
            PronunciationGradedPiece.Status.MISSED,
            grade(isCorrect = false, of = twice).firstMiss()?.status,
        )
    }

    @Test
    fun noSentencesDueShowsTheEndAtOnce() {
        assertEquals(RoundStep.Result(null), round().step)
    }
}
