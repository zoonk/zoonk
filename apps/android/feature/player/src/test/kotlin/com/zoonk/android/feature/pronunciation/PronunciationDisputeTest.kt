package com.zoonk.android.feature.pronunciation

import com.zoonk.android.data.ANA
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.MutationResult
import com.zoonk.android.feature.audio.DisputeAnswer
import com.zoonk.android.feature.audio.DisputeStep
import com.zoonk.android.feature.audio.FakeSpokenTakeApi
import com.zoonk.android.feature.audio.GradeOutcome
import com.zoonk.android.feature.audio.SpokenTakes
import com.zoonk.android.ui.components.TaskSegment
import com.zoonk.api.models.PronunciationAnswerGrade
import com.zoonk.api.models.PronunciationRoundResult
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.UUID

/**
 * "I said it right" in Say it again is a pure un-count: the take's sentence is neither right nor wrong, a round whose every take
 * was disputed closes without a result, and the end waits for a dispute on its way.
 */
@OptIn(ExperimentalCoroutinesApi::class)
class PronunciationDisputeTest {
    private val dispatcher = StandardTestDispatcher()
    private val api = FakeSpokenTakeApi()
    private val answered = mutableListOf<String>()
    private val finished = mutableListOf<String>()

    private fun TestScope.round(vararg grades: PronunciationAnswerGrade): PronunciationRound {
        val pending = grades.toMutableList()
        val cache = AppCache(FakeSession(AuthenticatedSession(ANA, "token", "local")), CoroutineScope(SupervisorJob() + dispatcher))
        return PronunciationRound(
            language = "es",
            sentences = listOf(sentence(1, "a"), sentence(2, "b")).take(grades.size.coerceAtLeast(1)),
            answer = { reviewId, _, _ ->
                answered += reviewId
                GradeOutcome.Graded(pending.removeAt(0))
            },
            complete = { roundId ->
                finished += roundId
                MutationResult.Done<PronunciationRoundResult>(RESULT)
            },
            takes = SpokenTakes(api, cache),
        )
    }

    @Test
    fun aDisputedTakeIsNeitherRightNorWrongAndSendsItsOwnRecording() =
        runTest(dispatcher) {
            val round = round(grade(isCorrect = false, disputeId = TAKE))
            round.record(round.attempt, RECORDING)
            assertEquals(mapOf(0 to TaskSegment.Wrong), round.outcomes)

            assertFalse(round.countsNothing)

            round.disputeTake()

            assertEquals(mapOf(0 to TaskSegment.Read), round.outcomes)
            assertTrue((round.step as RoundStep.Sentence).disputed)
            assertTrue(round.countsNothing)
            round.sendTakeRecording()
            assertArrayEquals(RECORDING.audio, api.recordings.single().second)

            round.next()
            assertNull(round.dispute)
            assertEquals(Unit, round.ended.value)
            assertTrue(finished.isEmpty())
        }

    @Test
    fun aTakeThatCountedStaysWrongAndTheRoundCounts() =
        runTest(dispatcher) {
            api.dispute = { DisputeAnswer.Counted }
            val round = round(grade(isCorrect = false, disputeId = TAKE))
            round.record(round.attempt, RECORDING)

            round.disputeTake()

            assertEquals(DisputeStep.Counted, round.dispute?.step)
            assertEquals(mapOf(0 to TaskSegment.Wrong), round.outcomes)
            round.next()
            assertEquals(RoundStep.Result(RESULT), round.step)
        }

    @Test
    fun theNextSentenceIsGradedOnlyOnceThePreviousSentencesDisputeLands() =
        runTest(dispatcher) {
            val first = CompletableDeferred<DisputeAnswer>()
            api.dispute = { first.await() }
            val round =
                round(
                    grade(isCorrect = false, disputeId = TAKE),
                    grade(isCorrect = true, of = sentence(2, "b")),
                )
            round.record(round.attempt, RECORDING)
            launch { round.disputeTake() }
            advanceUntilIdle()
            round.next()

            val recording = launch { round.record(round.attempt, RECORDING) }
            try {
                advanceUntilIdle()
                assertEquals("The server would count the first take before its dispute", 1, answered.size)
            } finally {
                first.complete(DisputeAnswer.Disputed(recordingWanted = false))
            }

            recording.join()
            assertEquals(2, answered.size)
            assertEquals(mapOf(0 to TaskSegment.Read, 1 to TaskSegment.Right), round.outcomes)
        }

    @Test
    fun theEndWaitsForTheLastSentencesDispute() =
        runTest(dispatcher) {
            val first = CompletableDeferred<DisputeAnswer>()
            val second = CompletableDeferred<DisputeAnswer>()
            api.dispute = { takeId -> if (takeId.toString() == TAKE) first.await() else second.await() }
            val round =
                round(
                    grade(isCorrect = false, disputeId = TAKE),
                    grade(isCorrect = false, of = sentence(2, "b"), disputeId = SECOND_TAKE),
                )
            round.record(round.attempt, RECORDING)
            launch { round.disputeTake() }
            advanceUntilIdle()
            round.next()
            val recording = launch { round.record(round.attempt, RECORDING) }
            first.complete(DisputeAnswer.Disputed(recordingWanted = false))
            recording.join()
            launch { round.disputeTake() }
            advanceUntilIdle()

            val ending = launch { round.next() }
            try {
                advanceUntilIdle()
                assertTrue(finished.isEmpty())
            } finally {
                second.complete(DisputeAnswer.Counted)
            }

            ending.join()
            assertEquals(mapOf(0 to TaskSegment.Read, 1 to TaskSegment.Wrong), round.outcomes)
            assertEquals(1, finished.size)
        }

    @Test
    fun aDisputeThatSettlesAfterTryAgainLeavesTheNewTakeAlone() =
        runTest(dispatcher) {
            val gate = CompletableDeferred<Unit>()
            api.dispute = {
                gate.await()
                DisputeAnswer.Disputed(recordingWanted = true)
            }
            val round = round(grade(isCorrect = false, disputeId = TAKE), grade(isCorrect = true))
            round.record(round.attempt, RECORDING)
            launch { round.disputeTake() }
            advanceUntilIdle()

            round.tryAgain()
            val recording = launch { round.record(round.attempt, RECORDING) }
            advanceUntilIdle()
            gate.complete(Unit)
            recording.join()
            advanceUntilIdle()

            assertEquals(mapOf(0 to TaskSegment.Right), round.outcomes)
            assertEquals(false, (round.step as RoundStep.Sentence).disputed)
        }

    @Test
    fun movingOnAfterADisputedTakeIsRetakenKeepsTheRetakesMark() =
        runTest(dispatcher) {
            val gate = CompletableDeferred<Unit>()
            api.dispute = {
                gate.await()
                DisputeAnswer.Disputed(recordingWanted = true)
            }
            val round = round(grade(isCorrect = false, disputeId = TAKE), grade(isCorrect = true))
            round.record(round.attempt, RECORDING)
            launch { round.disputeTake() }
            advanceUntilIdle()

            round.tryAgain()
            val recording = launch { round.record(round.attempt, RECORDING) }
            advanceUntilIdle()
            gate.complete(Unit)
            recording.join()
            round.next()
            advanceUntilIdle()

            assertEquals(TaskSegment.Right, round.outcomes[0])
        }

    @Test
    fun aRetakeWaitsForTheSameSentencesDispute() =
        runTest(dispatcher) {
            val gate = CompletableDeferred<Unit>()
            api.dispute = {
                gate.await()
                DisputeAnswer.Disputed(recordingWanted = false)
            }
            val round = round(grade(isCorrect = false, disputeId = TAKE), grade(isCorrect = true))
            round.record(round.attempt, RECORDING)
            launch { round.disputeTake() }
            advanceUntilIdle()

            try {
                round.tryAgain()
                assertNull((round.step as RoundStep.Sentence).grade)
                launch { round.record(round.attempt, RECORDING) }
                advanceUntilIdle()
                assertTrue(round.pending)
                assertEquals("The retake must not count the disputed take", 1, answered.size)
            } finally {
                gate.complete(Unit)
            }

            advanceUntilIdle()
            assertEquals(2, answered.size)
            assertEquals(TaskSegment.Right, round.outcomes[0])
        }

    @Test
    fun aDoubleTapSendsOneDisputeAndAFailedOneCanBeTriedAgain() =
        runTest(dispatcher) {
            val take = UUID.fromString(TAKE)
            val response = CompletableDeferred<Unit>()
            api.dispute = {
                response.await()
                throw ApiException(ApiError.Network)
            }
            val round = round(grade(isCorrect = false, disputeId = TAKE))
            round.record(round.attempt, RECORDING)

            try {
                launch { round.disputeTake() }
                launch { round.disputeTake() }
                advanceUntilIdle()
                assertEquals(DisputeStep.Asking, round.dispute?.step)
                assertEquals(listOf(take), api.disputes)
            } finally {
                response.complete(Unit)
            }

            advanceUntilIdle()
            assertEquals(DisputeStep.Open, round.dispute?.step)
            assertEquals(listOf(take), api.disputes)
            assertEquals(mapOf(0 to TaskSegment.Wrong), round.outcomes)
        }

    @Test
    fun seeResultIsBusyWhileTheLastSentencesDisputeIsOut() =
        runTest(dispatcher) {
            val gate = CompletableDeferred<Unit>()
            api.dispute = {
                gate.await()
                DisputeAnswer.Disputed(recordingWanted = false)
            }
            val round = round(grade(isCorrect = false, disputeId = TAKE))
            round.record(round.attempt, RECORDING)
            launch { round.disputeTake() }
            advanceUntilIdle()

            launch { round.next() }
            advanceUntilIdle()
            assertTrue("Try again is off while the round waits to end", round.pending)

            gate.complete(Unit)
            advanceUntilIdle()
            assertEquals(Unit, round.ended.value)
            assertFalse(round.pending)
        }

    private companion object {
        const val TAKE = "00000000-0000-4000-8000-000000000099"
        const val SECOND_TAKE = "00000000-0000-4000-8000-000000000100"
    }
}
