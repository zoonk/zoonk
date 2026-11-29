package com.zoonk.android.feature.session

import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.value
import com.zoonk.api.models.StudyBlock
import com.zoonk.api.models.StudyBlockSkipApplied
import com.zoonk.api.models.StudyBlockSkipChanged
import com.zoonk.api.models.StudyBlockSkipInputTarget
import com.zoonk.api.models.StudyBlockSkipResult
import com.zoonk.api.models.UnstartedStudyDay
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonArray
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.UUID

class StudySessionSkipTest {
    private val learner = AuthenticatedSession("ana", "token-a", "local-a")
    private val goal = UUID.randomUUID()
    private val revision = UUID.randomUUID()

    @Test
    fun anUnopenedDaysSkipNamesTheDisplayedWorkAndDate() =
        runTest {
            val api = FakeStudyApi()
            val changed = StudyBlockSkipResult.StudyBlockSkipChangedValue(StudyBlockSkipChanged(StudyBlockSkipChanged.Status.CHANGED))
            api.skipResult = changed
            val block =
                fixture(
                    "unstarted-study-day-blocks-inner",
                    "screen" to "mistakesPractice",
                    "skip" to "offer",
                    "skipRevision" to revision.toString(),
                )
            val unopened = decodeFixture<UnstartedStudyDay>("unstarted-study-day", "blocks" to JsonArray(listOf(block)))
            val day =
                com.zoonk.api.models.StudyDay
                    .UnstartedStudyDayValue(unopened)
                    .toDayView()
            val step = day.steps.single()

            assertEquals(StudyBlock.Skip.OFFER, step.skip)
            assertEquals(MutationResult.Done(changed), store(api).setBlockSkipped(goal, day, step))

            val (sentGoal, input) = api.skips.single()
            val target = input.target as StudyBlockSkipInputTarget.RefWrapper
            assertEquals(goal, sentGoal)
            assertEquals(day.localDate, input.shownDate)
            assertEquals(revision, input.skipRevision)
            assertEquals("America/Sao_Paulo", input.timeZone)
            assertTrue(input.skipped)
            assertEquals(step.position, target.value.ref.position)
            assertTrue(target.value.ref.flags.mistakesPractice == true)
        }

    @Test
    fun puttingBackUsesTheSavedBlockAndRereadsItsServerState() =
        runTest {
            val api = FakeStudyApi()
            val sessionId = api.session.id
            api.skipResult =
                StudyBlockSkipResult.StudyBlockSkipAppliedValue(StudyBlockSkipApplied(sessionId, StudyBlockSkipApplied.Status.APPLIED))
            val block =
                decodeFixture<StudyBlock>(
                    "study-block",
                    "status" to "skipped",
                    "skip" to "putBack",
                    "skipRevision" to revision.toString(),
                )
            api.session = api.session.copy(blocks = listOf(block))
            val store = store(api)
            val resource = store.day[sessionId]
            resource.load()
            val day = requireNotNull(resource.state.value.value).toDayView()
            val shown = day.steps.single()
            assertEquals(StudyBlock.Skip.PUT_BACK, shown.skip)
            assertTrue(shown.isFinished)

            api.session = api.session.copy(blocks = listOf(block.copy(status = StudyBlock.Status.PENDING, skip = StudyBlock.Skip.OFFER)))
            store.setBlockSkipped(goal, day, shown)
            resource.load()

            val (_, input) = api.skips.single()
            assertEquals(block.id, (input.target as StudyBlockSkipInputTarget.BlockWrapper).value.blockId)
            assertFalse(input.skipped)
            assertEquals(revision, input.skipRevision)
            val refreshed = requireNotNull(resource.state.value.value).toDayView().steps.single()
            assertEquals(StudyBlock.Skip.OFFER, refreshed.skip)
            assertFalse(refreshed.isFinished)
        }

    private fun TestScope.store(api: FakeStudyApi) =
        StudySessionStore(api, AppCache(FakeSession(learner), backgroundScope)) { "America/Sao_Paulo" }
}
