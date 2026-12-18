package com.zoonk.android.feature.essay

import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.runtime.snapshots.Snapshot
import com.zoonk.android.data.ANA
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DraftStore
import com.zoonk.android.data.DraftsChange
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.WritingRuns
import com.zoonk.android.navigation.AppLink
import com.zoonk.android.navigation.AppRoute
import com.zoonk.api.ApiJson
import com.zoonk.api.models.Essay
import com.zoonk.api.models.SaveWritingDraft
import com.zoonk.api.models.WritingAttempt
import com.zoonk.api.models.WritingDraft
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.util.UUID
import kotlin.time.Duration.Companion.days
import kotlin.time.Duration.Companion.minutes
import kotlin.time.TestTimeSource

@OptIn(ExperimentalCoroutinesApi::class)
class EssayViewModelTest {
    @get:Rule
    val folder = TemporaryFolder()

    private val dispatcher = StandardTestDispatcher()
    private val session = AuthenticatedSession(ANA, "token", "local")
    private val clock = TestTimeSource()
    private val network = MutableSharedFlow<Unit>()
    private val savedAnswer = essay(graded = listOf(LEVELS_RESULT)).drafts.single()

    @Before
    fun main() = Dispatchers.setMain(dispatcher)

    @After
    fun reset() = Dispatchers.resetMain()

    /** One device: its view models share the drafts kept on disk, as a reopened screen or a restarted app would. */
    private inner class Device(
        scope: TestScope,
        val api: FakeEssayApi,
    ) {
        // The app's scope runs in the test's time, unlike background work, so what a save waits on runs before the test reads it.
        private val app = CoroutineScope(SupervisorJob() + dispatcher)
        private val drafts = DraftStore(folder.newFolder(), app, io = dispatcher)
        val store = EssayStore(api, AppCache(FakeSession(session), app), drafts) { "UTC" }
        val kept = store.keptText(session, ESSAY_BLOCK)

        init {
            scope.launch { drafts.follow { DraftsChange(next = session.accountId) } }
        }

        suspend fun TestScope.open(): EssayViewModel {
            advanceUntilIdle()
            val viewModel = EssayViewModel(ESSAY_BLOCK, ESSAY_SESSION, store, kept, { AppRoute.Today }, app, network, clock)
            viewModel.essay.load()
            viewModel.arrive((viewModel.essay.state.value as LoadState.Loaded<*>).value as Essay)
            advanceUntilIdle()
            return viewModel
        }

        /** What a past visit kept on this device. */
        suspend fun TestScope.keptBefore(writing: KeptWriting) {
            advanceUntilIdle()
            kept.save(writing)
        }

        suspend fun keptOnDisk(): KeptWriting? {
            kept.flush()
            return kept.value.first()
        }
    }

    private suspend fun TestScope.opened(api: FakeEssayApi): EssayViewModel = with(Device(this, api)) { open() }

    /** Types into the field as the learner does: the edit is applied and the field's observer sees it. */
    private fun TestScope.type(
        viewModel: EssayViewModel,
        text: String,
    ) {
        viewModel.ui.value.field
            .setTextAndPlaceCursorAtEnd(text)
        Snapshot.sendApplyNotifications()
        runCurrent()
    }

    @Test
    fun skippingWaitsForTheDraftToSaveAndRefusesIfItConflicts() =
        runTest(dispatcher) {
            val device = Device(this, FakeEssayApi(essay(draft = "On this device.", draftRevision = 1)))
            val viewModel = with(device) { open() }
            viewModel.startWriting()
            type(viewModel, "The latest words.")

            val gate = CompletableDeferred<Unit>()
            device.api.saveGate = gate
            device.api.saveAnswers += DraftSave.Conflict(WritingDraft(ADMISSION, 2, "On the other device."))
            val flushed = async { viewModel.flushDraftBeforeSkip() }
            runCurrent()

            assertEquals(listOf("The latest words."), device.api.saved.map { it.text })
            assertFalse(flushed.isCompleted)
            gate.complete(Unit)
            assertFalse(flushed.await())
            assertEquals("The latest words.", device.keptOnDisk()?.text)

            viewModel.keepThis()
            assertTrue(viewModel.flushDraftBeforeSkip())
        }

    @Test
    fun aDraftSavedOnAnotherDeviceStopsSavingAndAsksBeforeAnythingIsOverwritten() =
        runTest(dispatcher) {
            val device = Device(this, FakeEssayApi(essay(draft = "Started on the phone.", draftRevision = 1)))
            device.api.saveAnswers += DraftSave.Conflict(WritingDraft(ADMISSION, 2, "Edited on the laptop."))
            val viewModel = with(device) { open() }

            viewModel.startWriting()
            type(viewModel, "Started on the phone, and finished here.")
            advanceUntilIdle()
            type(viewModel, "Started on the phone, and finished here. More.")
            advanceUntilIdle()

            assertEquals(listOf(1L), device.api.saved.map { it.revision })
            assertEquals(WritingDraft(ADMISSION, 2, "Edited on the laptop."), viewModel.ui.value.conflict)
            assertEquals("Started on the phone, and finished here. More.", viewModel.ui.value.text)
            assertEquals("Started on the phone, and finished here. More.", device.keptOnDisk()?.text)

            viewModel.keepThis()
            advanceUntilIdle()

            assertEquals(
                2L,
                device.api.saved
                    .last()
                    .revision,
            )
            assertEquals(
                "Started on the phone, and finished here. More.",
                device.api.saved
                    .last()
                    .text,
            )
            assertNull(viewModel.ui.value.conflict)
            assertNull(device.keptOnDisk())
        }

    @Test
    fun usingTheOtherDevicesDraftReplacesTheTextHereAndSavesNothing() =
        runTest(dispatcher) {
            val device = Device(this, FakeEssayApi(essay(draft = "Started on the phone.", draftRevision = 1)))
            device.api.saveAnswers += DraftSave.Conflict(WritingDraft(ADMISSION, 2, "Edited on the laptop."))
            val viewModel = with(device) { open() }

            type(viewModel, "Typed here.")
            advanceUntilIdle()
            viewModel.useOther()
            advanceUntilIdle()

            assertEquals("Edited on the laptop.", viewModel.ui.value.text)
            assertEquals(1, device.api.saved.size)
            assertNull(device.keptOnDisk())

            type(viewModel, "Edited on the laptop, then here.")
            advanceUntilIdle()
            assertEquals(
                2L,
                device.api.saved
                    .last()
                    .revision,
            )
        }

    @Test
    fun aConflictFoundWhileSendingStopsGradingUntilTheLearnerChooses() =
        runTest(dispatcher) {
            val api = FakeEssayApi(essay(draft = "Started here."))
            val other = WritingDraft(ADMISSION, 2, "Edited on the laptop.")
            api.saveAnswers += DraftSave.Conflict(other)
            api.grade = { savedAnswer }
            val device = Device(this, api)
            val viewModel = with(device) { open() }

            type(viewModel, ANSWER_TEXT)
            viewModel.send()
            advanceUntilIdle()

            assertEquals(emptyList<Any>(), api.submitted)
            assertEquals(WritingSend.Idle, viewModel.ui.value.send)
            assertEquals(other, viewModel.ui.value.conflict)
            assertEquals(ANSWER_TEXT, device.keptOnDisk()?.text)
        }

    @Test
    fun aSavesAnswerKeepsWhatWasTypedWhileItWasOut() =
        runTest(dispatcher) {
            val device = Device(this, FakeEssayApi())
            val viewModel = with(device) { open() }
            val gate = CompletableDeferred<Unit>()
            device.api.saveGate = gate

            type(viewModel, "first")
            advanceTimeBy(2_000)
            assertEquals(listOf("first"), device.api.saved.map { it.text })
            type(viewModel, "first plus a new paragraph")
            device.api.saveGate = null
            gate.complete(Unit)
            advanceTimeBy(100)

            assertEquals(
                KeptWriting("first plus a new paragraph", 1, ADMISSION.toString()),
                device.keptOnDisk()?.copy(writingMs = 0, version = null),
            )
            assertEquals("first plus a new paragraph", viewModel.ui.value.text)

            advanceUntilIdle()
            assertEquals(listOf(0L to "first", 1L to "first plus a new paragraph"), device.api.saved.map { it.revision to it.text })
            assertNull(device.keptOnDisk())
        }

    @Test
    fun aSavesAnswerKeepsTheReopenedEditorsDraft() =
        runTest(dispatcher) {
            val device = Device(this, FakeEssayApi())
            val first = with(device) { open() }
            val second = with(device) { open() }
            val gate = CompletableDeferred<Unit>()
            device.api.saveGate = gate

            type(first, "First editor")
            advanceTimeBy(2_000)
            assertEquals(listOf("First editor"), device.api.saved.map { it.text })
            type(second, "Unsaved in the second editor")
            runCurrent()
            device.api.saveGate = null
            gate.complete(Unit)
            runCurrent()

            assertEquals("Unsaved in the second editor", device.keptOnDisk()?.text)
        }

    @Test
    fun leavingSavesWhatAFailedSaveLeftOutWithoutAnotherKey() =
        runTest(dispatcher) {
            val device = Device(this, FakeEssayApi())
            val viewModel = with(device) { open() }
            device.api.saveError = ApiException(ApiError.Network)

            type(viewModel, "Typed offline.")
            advanceUntilIdle()
            assertEquals("Typed offline.", device.keptOnDisk()?.text)
            assertEquals(true, viewModel.ui.value.saveFailed)

            device.api.saveError = null
            viewModel.onStop()
            advanceUntilIdle()

            assertEquals(
                "Typed offline.",
                device.api.saved
                    .last()
                    .text,
            )
            assertEquals(2, device.api.saved.size)
            assertNull(device.keptOnDisk())
            assertEquals(false, viewModel.ui.value.saveFailed)
        }

    @Test
    fun theNetworkComingBackSavesWhatWasTypedOffline() =
        runTest(dispatcher) {
            val device = Device(this, FakeEssayApi())
            val viewModel = with(device) { open() }
            device.api.saveError = ApiException(ApiError.Network)

            type(viewModel, "Typed offline.")
            advanceUntilIdle()
            device.api.saveError = null
            network.emit(Unit)
            advanceUntilIdle()

            assertEquals(listOf("Typed offline.", "Typed offline."), device.api.saved.map { it.text })
            assertNull(device.keptOnDisk())
        }

    @Test
    fun openingAnAnswerAsksTheServerForNothing() =
        runTest(dispatcher) {
            val device = Device(this, FakeEssayApi())
            with(device) { keptBefore(KeptWriting("Typed before the app closed.", 0, ADMISSION.toString())) }

            val viewModel = with(device) { open() }

            assertEquals("Typed before the app closed.", viewModel.ui.value.text)
            assertEquals(emptyList<Any>(), device.api.started)
        }

    @Test
    fun aCopyKeptUnderAnotherAdmissionIsNeverOffered() =
        runTest(dispatcher) {
            val device = Device(this, FakeEssayApi(essay(draft = "The rewrite started on the laptop.", draftRevision = 1)))
            with(device) { keptBefore(KeptWriting("The first answer, typed here.", 9, "00000000-0000-4000-8000-0000000000a9")) }

            val viewModel = with(device) { open() }

            assertEquals("The rewrite started on the laptop.", viewModel.ui.value.text)
            assertNull(device.keptOnDisk())
        }

    @Test
    fun anAnswerClearedOnThisDeviceStaysCleared() =
        runTest(dispatcher) {
            val device = Device(this, FakeEssayApi(essay(draft = "old", draftRevision = 3)))
            with(device) { keptBefore(KeptWriting("", 3, ADMISSION.toString())) }

            val viewModel = with(device) { open() }

            assertEquals("", viewModel.ui.value.text)
            assertEquals(
                SaveExpectation(3, ""),
                device.api.saved
                    .single()
                    .let { SaveExpectation(it.revision, it.text) },
            )
        }

    @Test
    fun aSaveThatLandedWithoutItsAnswerDoesNotHideTheTextTypedAfterIt() =
        runTest(dispatcher) {
            // "first" was out at revision 0 and "second" kept when the app died; the server took "first" as revision 1.
            val device = Device(this, FakeEssayApi(essay(draft = "first", draftRevision = 1)))
            with(device) { keptBefore(KeptWriting("second", 0, ADMISSION.toString(), sending = "first")) }

            val viewModel = with(device) { open() }

            assertEquals("second", viewModel.ui.value.text)
            assertNull(viewModel.ui.value.conflict)
            assertEquals(
                SaveExpectation(1, "second"),
                device.api.saved
                    .single()
                    .let { SaveExpectation(it.revision, it.text) },
            )
        }

    @Test
    fun aNewerDraftFromElsewhereOnReopeningKeepsBothAndAsks() =
        runTest(dispatcher) {
            val device = Device(this, FakeEssayApi(essay(draft = "Saved on the laptop.", draftRevision = 4)))
            with(device) { keptBefore(KeptWriting("Typed here before.", 2, ADMISSION.toString())) }

            val viewModel = with(device) { open() }

            assertEquals("Typed here before.", viewModel.ui.value.text)
            assertEquals(
                "Saved on the laptop.",
                viewModel.ui.value.conflict
                    ?.text,
            )
            assertEquals(emptyList<Any>(), device.api.saved)
        }

    @Test
    fun aDraftSavedOnLeavingOpensAgainInTheSameApp() =
        runTest(dispatcher) {
            val api = FakeEssayApi()
            val device = Device(this, api)
            val first = with(device) { open() }
            val text = "Public money must be spent lawfully.\nEach branch checks its own acts.\nCongress exercises external control."
            first.startWriting()
            type(first, text)
            first.onStop()
            advanceUntilIdle()

            assertEquals(text, api.saved.single().text)
            assertNull(device.keptOnDisk())
            api.read = essay(draft = text, draftRevision = 1)
            first.essay.invalidate()

            val reopened = with(device) { open() }
            reopened.essay.load()
            reopened.arrive((reopened.essay.state.value as LoadState.Loaded).value)
            reopened.startWriting()
            assertEquals(text, reopened.ui.value.text)

            type(reopened, "$text\nThe two controls complement each other.")
            reopened.onStop()
            advanceUntilIdle()
            assertEquals(1L, api.saved.last().revision)
        }

    @Test
    fun theResultIsForWhatWasSent() =
        runTest(dispatcher) {
            val api = FakeEssayApi()
            val answer = CompletableDeferred<Unit>()
            api.grade = {
                answer.await()
                api.read = essay(graded = listOf(LEVELS_RESULT))
                api.read.drafts.single()
            }
            val viewModel = opened(api)

            viewModel.startWriting()
            type(viewModel, ANSWER_TEXT)
            viewModel.send()
            runCurrent()

            answer.complete(Unit)
            advanceUntilIdle()

            assertEquals(ADMISSION, api.submitted.single().admissionId)
            assertEquals(WritingMode.Result, viewModel.ui.value.mode)
            assertEquals(
                ANSWER_TEXT,
                viewModel.ui.value.latest
                    ?.text,
            )
        }

    @Test
    fun aGradeReplayedForTheFirstSendKeepsTheChangedTextForARewrite() =
        runTest(dispatcher) {
            val api = FakeEssayApi()
            api.grade = { throw ApiException(ApiError.Network) }
            val device = Device(this, api)
            val viewModel = with(device) { open() }

            type(viewModel, ANSWER_TEXT)
            viewModel.send()
            advanceUntilIdle()
            assertEquals(WritingSend.Failed, viewModel.ui.value.send)

            // The first send was graded; its answer was lost. The server replays that grade for any text.
            api.read = essay(graded = listOf(LEVELS_RESULT), status = "completed")
            api.grade = { savedAnswer }
            type(viewModel, "$ANSWER_TEXT Changed after the failure.")
            viewModel.send()
            advanceUntilIdle()

            assertEquals(
                ANSWER_TEXT,
                viewModel.ui.value.latest
                    ?.text,
            )
            assertEquals(
                "$ANSWER_TEXT Changed after the failure.",
                viewModel.ui.value.unsent
                    ?.text,
            )

            val kept = checkNotNull(device.keptOnDisk())
            assertEquals(ADMISSION.toString(), kept.admissionId)
            viewModel.onStop()
            advanceUntilIdle()
            val restored = with(device) { open() }
            assertEquals(WritingMode.Result, restored.ui.value.mode)
            assertEquals(
                kept.text,
                restored.ui.value.unsent
                    ?.text,
            )
            assertTrue(restored.ui.value.closed)
            api.starts += WritingStartAnswer.LimitReached(TOMORROW)
            restored.rewrite()
            advanceUntilIdle()
            assertEquals(WritingMode.Refused, restored.ui.value.mode)
            restored.backToResult()
            assertEquals(
                kept.text,
                restored.ui.value.unsent
                    ?.text,
            )
            assertEquals("", restored.ui.value.text)

            api.defaultStart = WritingStartAnswer.Ready(UUID.randomUUID())
            restored.rewrite()
            advanceUntilIdle()
            // The field's observer saves what the rewrite put back, once Compose applies the edit.
            Snapshot.sendApplyNotifications()
            advanceUntilIdle()
            assertEquals("$ANSWER_TEXT Changed after the failure.", restored.ui.value.text)
            assertTrue(restored.ui.value.canSend)
            assertEquals(api.defaultStart, WritingStartAnswer.Ready(api.saved.last().admissionId))
            restored.onStop()
            advanceUntilIdle()
            assertEquals(kept.text, with(device) { open() }.ui.value.text)
        }

    @Test
    fun aReplayShowsTheSavedAnswerAndKeepsEditsEvenIfTheBlockReadFails() =
        runTest(dispatcher) {
            val api = FakeEssayApi()
            api.grade = { throw ApiException(ApiError.Network) }
            val device = Device(this, api)
            val writer = with(device) { open() }
            val changed = "$ANSWER_TEXT Changed after the failure."

            writer.startWriting()
            type(writer, ANSWER_TEXT)
            writer.send()
            advanceUntilIdle()

            api.saveError = ApiException(ApiError.Network)
            api.grade = {
                api.readError = ApiException(ApiError.Network)
                savedAnswer
            }
            type(writer, changed)
            writer.send()
            advanceUntilIdle()

            assertEquals(changed, device.keptOnDisk()?.text)
            assertEquals(WritingMode.Result, writer.ui.value.mode)
            assertEquals(WritingSend.Idle, writer.ui.value.send)
            assertEquals(
                ANSWER_TEXT,
                writer.ui.value.latest
                    ?.text,
            )
            assertEquals(
                changed,
                writer.ui.value.unsent
                    ?.text,
            )
            val restored = with(device) { open() }
            assertEquals(savedAnswer, restored.ui.value.latest)
            assertEquals(
                changed,
                restored.ui.value.unsent
                    ?.text,
            )
        }

    @Test
    fun aGradeReplayedAfterReopeningKeepsTheChangedTextForARewrite() =
        runTest(dispatcher) {
            val api = FakeEssayApi()
            api.grade = { throw ApiException(ApiError.Network) }
            val device = Device(this, api)
            val first = with(device) { open() }
            val changed = "$ANSWER_TEXT Changed after the failure."

            type(first, ANSWER_TEXT)
            first.send()
            advanceUntilIdle()
            assertEquals(WritingSend.Failed, first.ui.value.send)

            // The server graded the first text before the response was lost, so it no longer takes draft saves.
            repeat(3) { api.saveAnswers += DraftSave.Closed }
            type(first, changed)
            first.onStop()
            advanceUntilIdle()
            assertEquals(changed, device.keptOnDisk()?.text)

            val reopened = with(device) { open() }
            reopened.startWriting()
            assertEquals(changed, reopened.ui.value.text)

            api.grade = {
                api.read = essay(graded = listOf(LEVELS_RESULT))
                api.read.drafts.single()
            }
            reopened.send()
            advanceUntilIdle()

            assertEquals(listOf(ADMISSION to ANSWER_TEXT, ADMISSION to changed), api.submitted.map { it.admissionId to it.text })
            assertEquals(WritingMode.Result, reopened.ui.value.mode)
            assertEquals(api.read.drafts, reopened.ui.value.results)
            assertEquals(
                changed,
                reopened.ui.value.unsent
                    ?.text,
            )
            assertEquals(changed, device.keptOnDisk()?.text)

            api.defaultStart = WritingStartAnswer.Ready(UUID.randomUUID())
            reopened.rewrite()
            advanceUntilIdle()
            assertEquals(changed, reopened.ui.value.text)
        }

    @Test
    fun aRewriteRefusedForAnAnswerGradedElsewhereShowsTheNewerOneAndKeepsTheEditsForItsRewrite() =
        runTest(dispatcher) {
            val api = FakeEssayApi(essay(draft = ANSWER_TEXT))
            val device = Device(this, api)
            val writer = with(device) { open() }
            writer.startWriting()
            api.grade = { throw ApiException(ApiError.Network) }
            writer.send()
            advanceUntilIdle()

            val original = savedAnswer
            val newer = original.copy(attemptId = UUID.randomUUID(), text = "Written elsewhere.")
            api.read = essay().copy(admissionId = UUID.randomUUID(), drafts = listOf(newer, original))
            api.grade = { original }
            val edits = "$ANSWER_TEXT Edited here."
            type(writer, edits)
            writer.send()
            advanceUntilIdle()
            writer.arrive(api.read)
            assertEquals(WritingMode.Result, writer.ui.value.mode)
            assertEquals(original, writer.ui.value.latest)
            assertEquals(
                edits,
                writer.ui.value.unsent
                    ?.text,
            )

            api.staleAttempt = original.attemptId
            val rewrite = UUID.randomUUID()
            api.defaultStart = WritingStartAnswer.Ready(rewrite)
            writer.rewrite()
            advanceUntilIdle()

            // Nothing starts without a press on the newer answer: it shows, and the edits wait for its rewrite.
            assertEquals(listOf(original.attemptId), api.started)
            assertEquals(listOf(newer, original), writer.ui.value.results)
            assertEquals(WritingMode.Result, writer.ui.value.mode)
            assertEquals(
                edits,
                writer.ui.value.unsent
                    ?.text,
            )

            writer.onStop()
            advanceUntilIdle()
            val reopened = with(device) { open() }
            assertEquals(edits, device.keptOnDisk()?.text)
            assertEquals(UnsentEdit(edits, original.attemptId.toString()), reopened.ui.value.unsent)
            assertEquals(newer, reopened.ui.value.latest)

            reopened.rewrite()
            advanceUntilIdle()
            Snapshot.sendApplyNotifications()
            advanceUntilIdle()

            assertEquals(listOf(original.attemptId, newer.attemptId), api.started)
            assertEquals(WritingMode.Write, reopened.ui.value.mode)
            assertEquals(edits, reopened.ui.value.text)
            assertEquals(WritingDraft(rewrite, 0, newer.text), reopened.ui.value.conflict)

            // The app stops before the learner picks: the block names the rewrite, which has no draft, and asks again.
            reopened.onStop()
            advanceUntilIdle()
            api.read = api.read.copy(admissionId = rewrite)
            val again = with(device) { open() }
            assertEquals(original.attemptId.toString(), device.keptOnDisk()?.graded)
            assertEquals(UnsentEdit(edits, original.attemptId.toString()), again.ui.value.unsent)

            again.rewrite()
            advanceUntilIdle()
            Snapshot.sendApplyNotifications()
            advanceUntilIdle()

            assertEquals(edits, again.ui.value.text)
            assertEquals(WritingDraft(rewrite, 0, newer.text), again.ui.value.conflict)
            assertEquals(emptyList<Any>(), api.saved.filter { it.admissionId == rewrite })

            again.keepThis()
            advanceUntilIdle()
            assertEquals(SaveWritingDraft(rewrite, 0, edits), api.saved.last())
        }

    @Test
    fun aNewerAnswerThatAlreadyHoldsTheEditsKeptHereLeavesNothingToRewriteFrom() =
        runTest(dispatcher) {
            val api = FakeEssayApi(essay(draft = ANSWER_TEXT))
            val device = Device(this, api)
            val writer = with(device) { open() }
            writer.startWriting()
            api.grade = { throw ApiException(ApiError.Network) }
            writer.send()
            advanceUntilIdle()

            val original = savedAnswer
            val edits = "$ANSWER_TEXT Edited here."
            val newer = original.copy(attemptId = UUID.randomUUID(), text = edits)
            api.read = essay().copy(admissionId = UUID.randomUUID(), drafts = listOf(newer, original))
            api.grade = { original }
            type(writer, edits)
            writer.send()
            advanceUntilIdle()
            writer.arrive(api.read)
            assertEquals(
                edits,
                writer.ui.value.unsent
                    ?.text,
            )

            api.staleAttempt = original.attemptId
            writer.rewrite()
            advanceUntilIdle()

            assertEquals(newer, writer.ui.value.latest)
            assertNull(writer.ui.value.unsent)
            assertNull(device.keptOnDisk())
        }

    @Test
    fun replayingWhileAnotherDeviceWritesAsksBeforeReplacingItsDraft() =
        runTest(dispatcher) {
            val edits = "$ANSWER_TEXT Edited here."
            val api = FakeEssayApi(essay(draft = edits))
            val writer = opened(api)
            writer.startWriting()
            val other = WritingDraft(UUID.randomUUID(), 1, "Writing elsewhere.")
            api.read = essay(graded = listOf(LEVELS_RESULT)).copy(admissionId = other.admissionId, draft = other)
            api.grade = { savedAnswer }
            writer.send()
            advanceUntilIdle()
            assertEquals(savedAnswer, writer.ui.value.latest)

            api.defaultStart = WritingStartAnswer.Ready(other.admissionId)
            api.saveAnswers += DraftSave.Conflict(other)
            writer.rewrite()
            advanceUntilIdle()
            Snapshot.sendApplyNotifications()
            advanceUntilIdle()

            assertEquals(listOf(ATTEMPT), api.started)
            assertEquals(0L, api.saved.single().revision)
            assertEquals(other, writer.ui.value.conflict)
            assertEquals(edits, writer.ui.value.text)
        }

    @Test
    fun rewritingFromHistoryRecoversOnlyTheEditsForThatAnswer() =
        runTest(dispatcher) {
            val read = essay(graded = listOf(LEVELS_RESULT), status = "completed")
            val api = FakeEssayApi(read)
            val device = Device(this, api)
            val changed = "$ANSWER_TEXT Added after sending."
            with(device) { keptBefore(KeptWriting(changed, 1, ADMISSION.toString())) }
            val graded = read.drafts.single()
            val answer =
                WritingAttempt(
                    grade = graded.grade,
                    text = graded.text,
                    admissionId = requireNotNull(read.admissionId),
                    attemptId = graded.attemptId,
                    context = read.context,
                    goalId = read.goalId,
                    itemId = read.itemId,
                    question = read.question,
                    submittedAt = graded.submittedAt,
                    writing = read.writing,
                    blockId = ESSAY_BLOCK,
                )
            val rewrite = UUID.randomUUID()
            api.defaultStart = WritingStartAnswer.Ready(rewrite)
            val newer = graded.copy(attemptId = UUID.randomUUID(), text = "Written elsewhere.")
            api.read = read.copy(drafts = listOf(newer, graded))
            api.staleAttempt = graded.attemptId
            val moved = device.store.rewrite(answer.copy(admissionId = UUID.randomUUID()), ESSAY_BLOCK)
            assertEquals(MutationResult.Done(WritingStartAnswer.Moved(newer)), moved)
            assertEquals(listOf(graded.attemptId), api.started)
            assertEquals(emptyList<Any>(), api.saved)
            api.staleAttempt = null
            device.store.rewrite(answer.copy(admissionId = UUID.randomUUID()), ESSAY_BLOCK)
            assertEquals(graded.text, api.saved.last().text)
            val other = WritingDraft(rewrite, 1, "Started on another device.")
            api.read = api.read.copy(admissionId = rewrite, draft = other)
            api.saveAnswers += DraftSave.Conflict(other)
            device.store.rewrite(answer, ESSAY_BLOCK)
            assertEquals(changed, api.saved.last().text)
            val reopened = with(device) { open() }
            assertEquals(other, reopened.ui.value.conflict)
            assertEquals(changed, reopened.ui.value.text)
        }

    @Test
    fun editsKeptAfterAGradeWaitForTheNextRewriteWhicheverAdmissionTheBlockNames() =
        runTest(dispatcher) {
            val api = FakeEssayApi(essay(graded = listOf(LEVELS_RESULT)).copy(admissionId = UUID.randomUUID()))
            val device = Device(this, api)
            val kept = KeptWriting("Changed text", 1, ADMISSION.toString(), graded = UUID.randomUUID().toString())
            with(device) { keptBefore(kept) }

            val restored = with(device) { open() }

            assertEquals(WritingMode.Result, restored.ui.value.mode)
            assertEquals(UnsentEdit(kept.text, checkNotNull(kept.graded)), restored.ui.value.unsent)
            assertEquals(kept.text, device.keptOnDisk()?.text)
            assertEquals(emptyList<Any>(), api.saved)
        }

    @Test
    fun aRestoredRouteDoesNotFollowARequestOrStartAgain() =
        runTest(dispatcher) {
            val api = FakeEssayApi()
            val device = Device(this, api)
            val runs = WritingRuns(write = "writeWritingPrompt", ready = "ready")

            for (outcome in listOf("run-1", "failed", "signUp", "limit", "removed")) {
                val live = AppRoute.Essay(ESSAY_BLOCK.toString(), writing = outcome, taskDescription = "Old task")
                val saved = ApiJson.encodeToString(AppRoute.serializer(), live)
                val restored = ApiJson.decodeFromString(AppRoute.serializer(), saved) as AppRoute.Essay
                assertEquals(AppRoute.Essay(ESSAY_BLOCK.toString()), restored)
                val model = WritingStartViewModel(ESSAY_BLOCK, WritingBefore.of(restored.writing), device.store, runs)
                advanceUntilIdle()
                assertEquals(WritingStartState.Available, model.state.value)
            }

            assertEquals(emptyList<String>(), runs.followed)
            assertEquals(emptyList<UUID?>(), api.started)
        }

    @Test
    fun aLinkToAQuestionOnlyStartsAfterWriteIsTapped() =
        runTest(dispatcher) {
            val api = FakeEssayApi()
            val device = Device(this, api)
            val runs = WritingRuns(write = "writeWritingPrompt", ready = "ready")
            val link = AppLink.parse("/essay/$ESSAY_BLOCK?writing=run-1") as AppRoute.Essay
            val model = WritingStartViewModel(ESSAY_BLOCK, WritingBefore.of(link.writing), device.store, runs)

            advanceUntilIdle()
            assertEquals(WritingStartState.Available, model.state.value)
            assertEquals(emptyList<String>(), runs.followed)
            assertEquals(emptyList<UUID?>(), api.started)

            model.requestStart()
            advanceUntilIdle()
            assertEquals(WritingStartState.Ready, model.state.value)
            assertEquals(listOf<UUID?>(null), api.started)
        }

    @Test
    fun writingTimeIsTimeOnScreenAndNeverPastWhatTheApiTakes() =
        runTest(dispatcher) {
            val api = FakeEssayApi()
            api.grade = { savedAnswer }
            val viewModel = opened(api)

            type(viewModel, "Started.")
            clock += 5.minutes
            viewModel.onStop()
            clock += 3.days
            type(viewModel, ANSWER_TEXT)
            clock += 2.minutes
            viewModel.send()
            advanceUntilIdle()
            assertEquals(7.minutes.inWholeMilliseconds, api.submitted.single().durationMs)

            val long = FakeEssayApi()
            long.grade = { savedAnswer }
            val left = opened(long)
            type(left, ANSWER_TEXT)
            clock += 2.days
            left.send()
            advanceUntilIdle()
            assertEquals(1.days.inWholeMilliseconds, long.submitted.single().durationMs)
        }

    @Test
    fun aRewriteRefusedForTheDayIsRefusedBeforeAnythingIsWritten() =
        runTest(dispatcher) {
            val api = FakeEssayApi(essay(graded = listOf(LEVELS_RESULT)))
            val viewModel = opened(api)
            assertEquals(WritingMode.Result, viewModel.ui.value.mode)
            api.starts += WritingStartAnswer.LimitReached(TOMORROW)

            viewModel.rewrite()
            advanceUntilIdle()

            assertEquals(ATTEMPT, api.started.last())
            assertEquals(WritingMode.Refused, viewModel.ui.value.mode)
            assertEquals(emptyList<Any>(), api.saved)
        }

    @Test
    fun anUnfinishedRewriteOnACompletedBlockKeepsEditsAcrossVisits() =
        runTest(dispatcher) {
            val read = essay(graded = listOf(LEVELS_RESULT), draft = ANSWER_TEXT, draftRevision = 1, status = "completed")
            val device = Device(this, FakeEssayApi(read))
            val first = with(device) { open() }
            assertTrue(first.ui.value.canSend)
            type(first, "")
            first.onStop()
            advanceUntilIdle()
            val cleared = with(device) { open() }
            assertEquals(WritingMode.Question, cleared.ui.value.mode)
            assertFalse(cleared.ui.value.canSend)
            cleared.startWriting()
            val revised = "$ANSWER_TEXT\nCongress reviews the accounts."
            type(cleared, revised)
            cleared.onStop()
            advanceUntilIdle()

            val returned = with(device) { open() }
            assertEquals(revised, returned.ui.value.text)
            assertTrue(returned.ui.value.canSend)
        }

    @Test
    fun aZeroOnACompletedRewriteCanBeRewrittenWithoutFinishingAgain() =
        runTest(dispatcher) {
            val api = FakeEssayApi(essay(graded = listOf(LEVELS_RESULT), draft = ANSWER_TEXT, status = "completed"))
            val writer = opened(api)
            writer.startWriting()
            api.grade = {
                api.read = essay(graded = listOf(ZEROED_RESULT, LEVELS_RESULT), status = "completed")
                api.read.drafts.first()
            }
            writer.send()
            advanceUntilIdle()
            assertTrue(writer.ui.value.closed)
            writer.arrive(api.read)
            assertFalse(writer.ui.value.startAtEnd)
            assertTrue(opened(api).ui.value.startAtEnd)
            writer.finish()
            advanceUntilIdle()
            assertEquals(0, api.finishes)
            writer.rewrite()
            advanceUntilIdle()
            assertEquals(WritingMode.Write, writer.ui.value.mode)
            assertEquals(ANSWER_TEXT, writer.ui.value.text)
        }

    @Test
    fun finishingAndRewritingCannotBothStartBeforeTheBarUpdates() =
        runTest(dispatcher) {
            val read = essay(graded = listOf(LEVELS_RESULT))
            val continuing = FakeEssayApi(read)
            val first = opened(continuing)
            first.finish()
            first.rewrite()
            advanceUntilIdle()
            assertEquals(1, continuing.finishes)
            assertTrue(continuing.started.isEmpty())

            val rewriting = FakeEssayApi(read)
            val second = opened(rewriting)
            second.rewrite()
            second.finish()
            advanceUntilIdle()
            assertEquals(1, rewriting.started.size)
            assertEquals(0, rewriting.finishes)
            assertEquals(WritingMode.Write, second.ui.value.mode)
        }

    @Test
    fun anAdmittedRewriteStartsFromTheGradedText() =
        runTest(dispatcher) {
            val api = FakeEssayApi(essay(graded = listOf(LEVELS_RESULT)))
            val viewModel = opened(api)

            viewModel.rewrite()
            advanceUntilIdle()
            Snapshot.sendApplyNotifications()
            advanceUntilIdle()

            assertEquals(WritingMode.Write, viewModel.ui.value.mode)
            assertEquals(ANSWER_TEXT, viewModel.ui.value.text)
            assertNotNull(api.saved.lastOrNull())

            api.grade = {
                api.read = essay(graded = listOf(LEVELS_RESULT, LEVELS_RESULT))
                api.read.drafts.first()
            }
            viewModel.send()
            advanceUntilIdle()
            assertEquals(api.read.drafts, viewModel.ui.value.results)
        }

    private data class SaveExpectation(
        val revision: Long,
        val text: String,
    )
}
