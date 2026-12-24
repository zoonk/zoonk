package com.zoonk.android.feature.audio

import com.zoonk.android.data.ANA
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.UUID

/**
 * "I said it right" asks once and answers the bar's three states; the graded bytes stay only until the server kept them or said
 * it won't, and a failed send keeps them for "Try sending again".
 */
@OptIn(ExperimentalCoroutinesApi::class)
class TakeDisputeTest {
    private val dispatcher = StandardTestDispatcher()
    private val api = FakeSpokenTakeApi()
    private val takes =
        SpokenTakes(
            api,
            AppCache(
                FakeSession(AuthenticatedSession(ANA, "token", "local")),
                CoroutineScope(SupervisorJob() + dispatcher),
            ),
        )
    private val audio = byteArrayOf(1, 2, 3)
    private val take = TakeDispute(TAKE, VoiceRecording(audio, 1_200))

    @Test
    fun aDisputedTakeAsksForItsRecordingAndSendsTheGradedBytesOnce() =
        runTest(dispatcher) {
            assertTrue(take.dispute(takes))
            assertEquals(DisputeStep.Disputed(RecordingAsk.Offered), take.step)
            assertFalse(take.dispute(takes))

            take.sendRecording(takes)

            assertEquals(DisputeStep.Disputed(RecordingAsk.Sent), take.step)
            assertEquals(listOf(TAKE), api.disputes)
            assertEquals(TAKE, api.recordings.single().first)
            assertArrayEquals(audio, api.recordings.single().second)
            assertFalse(take.holdsRecording)
        }

    @Test
    fun aTakeThatCountedKeepsItsVerdictAndLetsTheBytesGo() =
        runTest(dispatcher) {
            api.dispute = { DisputeAnswer.Counted }

            assertFalse(take.dispute(takes))

            assertEquals(DisputeStep.Counted, take.step)
            assertEquals(DisputeNotice.Counted, take.notice)
            assertFalse(take.holdsRecording)
        }

    @Test
    fun aDisputeThatDidNotGetThroughGivesTheActionBackAndSaysSoUntilItIsTappedAgain() =
        runTest(dispatcher) {
            api.dispute = { throw ApiException(ApiError.Network) }

            assertFalse(take.dispute(takes))

            assertEquals(DisputeStep.Open, take.step)
            assertEquals(DisputeNotice.Failed, take.notice)
            assertTrue(take.holdsRecording)

            api.dispute = { DisputeAnswer.Disputed(recordingWanted = true) }
            assertTrue(take.dispute(takes))
            assertNull(take.notice)
        }

    @Test
    fun noRoomForRecordingsLeavesNoAsk() =
        runTest(dispatcher) {
            api.dispute = { DisputeAnswer.Disputed(recordingWanted = false) }

            assertTrue(take.dispute(takes))

            assertEquals(DisputeStep.Disputed(RecordingAsk.Absent), take.step)
            assertFalse(take.holdsRecording)
        }

    @Test
    fun aFailedSendKeepsTheBytesForTryAgainAndARefusalDropsTheAsk() =
        runTest(dispatcher) {
            take.dispute(takes)
            api.share = { _, _ -> throw ApiException(ApiError.Network) }

            take.sendRecording(takes)

            assertEquals(DisputeStep.Disputed(RecordingAsk.Failed), take.step)
            assertTrue(take.holdsRecording)

            api.share = { _, _ -> false }
            take.sendRecording(takes)

            assertEquals(DisputeStep.Disputed(RecordingAsk.Absent), take.step)
            assertFalse(take.holdsRecording)
            assertEquals(2, api.recordings.size)
        }

    private companion object {
        val TAKE: UUID = UUID.fromString("00000000-0000-4000-8000-000000000042")
    }
}
