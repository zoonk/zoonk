package com.zoonk.android.feature.player

import com.zoonk.android.data.MutationResult
import com.zoonk.android.navigation.AppRoute
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Test
import java.util.UUID

/** Up next's Start and Stop after the learner left during a slow request and came back before it answered. */
class SessionMoverTest {
    private val answers = ArrayDeque<CompletableDeferred<MutationResult<AppRoute>>>()

    private val steps =
        object : SessionSteps {
            override suspend fun continueSession(sessionId: UUID) = answer()

            override suspend fun stop(sessionId: UUID) = answer()

            private suspend fun answer(): MutationResult<AppRoute> =
                CompletableDeferred<MutationResult<AppRoute>>().also { answers += it }.await()
        }

    private val mover = SessionMover(steps, CoroutineScope(SupervisorJob() + Dispatchers.Unconfined))
    private val session = UUID.randomUUID()

    @Test
    fun comingBackBeforeASlowStopAnswersLeavesStartAndStopFree() {
        mover.stop(session)
        assertEquals(SessionStep.Stop, mover.move.pending)

        mover.visit.end()

        assertFalse(mover.move.busy)
    }

    @Test
    fun theOldRequestLandingLaterLeavesTheNewVisitsStartAlone() {
        mover.stop(session)
        val old = answers.removeFirst()
        mover.visit.end()

        mover.continueSession(session)
        old.complete(MutationResult.Done(AppRoute.Today))

        assertEquals(SessionStep.Continue, mover.move.pending)
        assertNull(mover.route.value)

        answers.removeFirst().complete(MutationResult.Done(AppRoute.Today))

        assertNull(mover.move.pending)
        assertEquals(AppRoute.Today, mover.route.value)
    }
}
