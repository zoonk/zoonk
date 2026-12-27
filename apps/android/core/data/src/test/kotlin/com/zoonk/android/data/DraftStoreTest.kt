package com.zoonk.android.data

import androidx.datastore.core.Serializer
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.CoroutineExceptionHandler
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.asCoroutineDispatcher
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.Serializable
import kotlinx.serialization.builtins.ListSerializer
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream
import java.util.concurrent.Executors
import kotlin.coroutines.CoroutineContext

@Serializable
data class EssayDraft(
    val text: String,
)

@OptIn(ExperimentalCoroutinesApi::class)
class DraftStoreTest {
    @get:Rule
    val folder = TemporaryFolder()

    private val api =
        FakeSessionApi().apply { accounts += mapOf("token-a" to ANA, "token-a2" to ANA, "token-b" to BIA, "guest" to GUEST) }

    private fun TestScope.sessions(drafts: DraftStore) = SessionStore(api, MemoryCredentials(), drafts, { _, _ -> }, {})

    private fun TestScope.drafts() =
        DraftStore(
            folder.root,
            CoroutineScope(SupervisorJob() + StandardTestDispatcher(testScheduler)),
            io = StandardTestDispatcher(testScheduler),
        )

    private fun entries(accountId: String): String? = File(folder.root, "$accountId.json").takeIf { it.exists() }?.readText()

    @Test
    fun anEarlierLearnersLateSavesNeverReachTheNextLearner() =
        runTest {
            val drafts = drafts()
            val sessions = sessions(drafts).apply { restore() }
            sessions.signIn { "token-a" }
            val ana = sessions.current!!
            val essay = drafts.open(ana, "essay:1", EssayDraft.serializer())
            essay.save(EssayDraft("Ana's first draft"))
            val late = drafts.open(ana, "essay:2", EssayDraft.serializer())

            sessions.signIn { "token-b" }
            val bia = sessions.current!!
            drafts.open(bia, "essay:1", EssayDraft.serializer()).save(EssayDraft("Bia's essay"))
            essay.saveDebounced(EssayDraft("Ana typed more"))
            essay.remove()
            late.save(EssayDraft("Ana's late save"))
            advanceUntilIdle()

            assertEquals("""{"entries":{"essay:1":{"text":"Ana's first draft"}}}""", entries(ANA))
            assertEquals("""{"entries":{"essay:1":{"text":"Bia's essay"}}}""", entries(BIA))
            assertNull(essay.value.first())
        }

    @Test
    fun signingInAgainToTheSameAccountKeepsAPendingSave() =
        runTest {
            val drafts = drafts()
            val sessions = sessions(drafts).apply { restore() }
            sessions.signIn { "token-a" }
            val essay = drafts.open(sessions.current!!, "essay:1", EssayDraft.serializer())
            essay.saveDebounced(EssayDraft("kept"))
            sessions.signIn { "token-a2" }
            advanceUntilIdle()
            assertEquals("""{"entries":{"essay:1":{"text":"kept"}}}""", entries(ANA))
        }

    @Test
    fun aLearnerSignedOutOrSwitchedAwayFindsTheirDraftOnSigningInAgain() =
        runTest {
            val drafts = drafts()
            val sessions = sessions(drafts).apply { restore() }
            sessions.signIn { "token-a" }
            drafts.open(sessions.current!!, "essay:1", EssayDraft.serializer()).saveDebounced(EssayDraft("typed"))
            advanceTimeBy(100)
            sessions.signOut()
            sessions.signIn { "token-a2" }
            sessions.expire(sessions.current!!)
            sessions.signIn { "token-b" }
            sessions.signIn { "token-a" }
            assertEquals(EssayDraft("typed"), drafts.open(sessions.current!!, "essay:1", EssayDraft.serializer()).value.first())
        }

    @Test
    fun aSaveAlreadyWritingWhenTheLearnerSignsOutLands() =
        runTest {
            val io = HeldDispatcher(StandardTestDispatcher(testScheduler))
            val drafts = DraftStore(folder.root, CoroutineScope(SupervisorJob() + StandardTestDispatcher(testScheduler)), io = io)
            val sessions = sessions(drafts).apply { restore() }
            sessions.signIn { "token-a" }
            val essay = drafts.open(sessions.current!!, "essay:1", EssayDraft.serializer())
            essay.save(EssayDraft("earlier"))
            essay.saveDebounced(EssayDraft("latest"))
            runCurrent()
            io.held = true
            advanceTimeBy(500)
            runCurrent()
            val leaving = launch { sessions.signOut() }
            runCurrent()
            io.release()
            leaving.join()
            sessions.signIn { "token-a" }
            assertEquals(EssayDraft("latest"), drafts.open(sessions.current!!, "essay:1", EssayDraft.serializer()).value.first())
        }

    @Test
    fun aScreensFlushCancelledMidwayStillLandsTheSave() =
        runTest {
            val io = HeldDispatcher(StandardTestDispatcher(testScheduler))
            val drafts = DraftStore(folder.root, CoroutineScope(SupervisorJob() + StandardTestDispatcher(testScheduler)), io = io)
            val sessions = sessions(drafts).apply { restore() }
            sessions.signIn { "token-a" }
            val essay = drafts.open(sessions.current!!, "essay:1", EssayDraft.serializer())
            essay.save(EssayDraft("earlier"))
            essay.saveDebounced(EssayDraft("latest"))
            runCurrent()
            io.held = true
            advanceTimeBy(500)
            runCurrent()
            val stopping = launch { essay.flush() }
            runCurrent()
            stopping.cancel()
            io.release()
            advanceUntilIdle()
            sessions.signOut()
            sessions.signIn { "token-a" }
            assertEquals(EssayDraft("latest"), drafts.open(sessions.current!!, "essay:1", EssayDraft.serializer()).value.first())
        }

    @Test
    fun aGuestsPendingSaveMovesWithTheGuestToTheAccount() =
        runTest {
            val drafts = drafts()
            val sessions = sessions(drafts).apply { restore() }
            val answers = ListSerializer(EssayDraft.serializer())
            val lesson = "player.unsent.lesson"
            sessions.signIn { "token-a" }
            drafts.open(sessions.current!!, lesson, answers).save(listOf(EssayDraft("account miss")))
            sessions.signOut()
            sessions.signIn(asGuest = true) { "guest" }
            val guest = sessions.current!!
            drafts.open(guest, lesson, answers).save(listOf(EssayDraft("guest retry")))
            drafts.open(guest, "focus:1", EssayDraft.serializer()).save(EssayDraft("saved"))
            drafts.open(guest, "essay:1", EssayDraft.serializer()).saveDebounced(EssayDraft("pending"))
            advanceTimeBy(100)

            sessions.signIn { current -> "token-a".also { assertEquals(guest, current) } }
            advanceUntilIdle()

            assertNull(entries(GUEST))
            assertEquals(
                listOf(EssayDraft("account miss")),
                drafts.open(sessions.current!!, lesson, answers).value.first(),
            )
            assertEquals(
                listOf(EssayDraft("guest retry")),
                drafts.open(sessions.current!!, "guest.$GUEST.$lesson", answers).value.first(),
            )
            val moved = drafts.open(sessions.current!!, "essay:1", EssayDraft.serializer())
            assertEquals(EssayDraft("pending"), moved.value.first())
            assertEquals(EssayDraft("saved"), drafts.open(sessions.current!!, "focus:1", EssayDraft.serializer()).value.first())
        }

    @Test
    fun aGuestWhoseStartIsCancelledOnceSignedInStillSavesDrafts() =
        runTest {
            val drafts = drafts()
            val sessions = sessions(drafts).apply { restore() }
            val start = launch { sessions.signIn(asGuest = true) { "guest" } }
            launch {
                sessions.state.first { it is SessionState.SignedIn }
                start.cancel()
            }
            advanceUntilIdle()

            drafts.open(sessions.current!!, "essay:1", EssayDraft.serializer()).save(EssayDraft("kept"))
            advanceUntilIdle()

            assertEquals("""{"entries":{"essay:1":{"text":"kept"}}}""", entries(GUEST))
        }

    @Test
    fun aRegisteredLearnersDraftsNeverMoveToTheNextAccount() =
        runTest {
            val drafts = drafts()
            val sessions = sessions(drafts).apply { restore() }
            sessions.signIn { "token-a" }
            drafts.open(sessions.current!!, "essay:1", EssayDraft.serializer()).save(EssayDraft("Ana's"))
            sessions.signIn { "token-b" }
            assertNull(drafts.open(sessions.current!!, "essay:1", EssayDraft.serializer()).value.first())
        }

    @Test
    fun aSaveAfterSignOutIsDropped() =
        runTest {
            val drafts = drafts()
            val sessions = sessions(drafts).apply { restore() }
            sessions.signIn { "token-a" }
            val essay = drafts.open(sessions.current!!, "essay:1", EssayDraft.serializer())
            essay.save(EssayDraft("before"))
            sessions.signOut()
            essay.save(EssayDraft("after sign-out"))
            essay.saveDebounced(EssayDraft("debounced after sign-out"))
            advanceUntilIdle()
            assertEquals("""{"entries":{"essay:1":{"text":"before"}}}""", entries(ANA))
        }

    @Test
    fun aLeavingGuestsAndADeletedAccountsDraftsAreDeleted() =
        runTest {
            val drafts = drafts()
            val sessions = sessions(drafts).apply { restore() }
            sessions.signIn(asGuest = true) { "guest" }
            drafts.open(sessions.current!!, "essay:1", EssayDraft.serializer()).save(EssayDraft("guest's"))
            sessions.signOut()
            sessions.signIn { "token-a" }
            drafts.open(sessions.current!!, "essay:1", EssayDraft.serializer()).save(EssayDraft("Ana's"))
            sessions.forgetDeletedAccount(sessions.current!!)
            sessions.signIn { "token-b" }
            val bia = sessions.current!!
            drafts.open(bia, "essay:1", EssayDraft.serializer()).save(EssayDraft("Bia's"))
            sessions.expire(bia)
            sessions.forgetDeletedAccount(bia)
            advanceUntilIdle()
            assertTrue(
                folder.root
                    .listFiles()
                    .orEmpty()
                    .isEmpty(),
            )
        }

    @Test
    fun twoHandlesOnOneKeySeeTheLastWrite() =
        runTest {
            val drafts = drafts()
            val sessions = sessions(drafts).apply { restore() }
            sessions.signIn { "token-a" }
            val first = drafts.open(sessions.current!!, "essay:1", EssayDraft.serializer())
            val second = drafts.open(sessions.current!!, "essay:1", EssayDraft.serializer())
            first.saveDebounced(EssayDraft("one"))
            second.saveDebounced(EssayDraft("two"))
            advanceUntilIdle()
            assertEquals(EssayDraft("two"), first.value.first())
            assertEquals(EssayDraft("two"), second.value.first())
            second.flush()
            first.save(EssayDraft("three"))
            assertEquals(EssayDraft("three"), second.value.first())
        }

    @Test
    fun aDraftTheDiskRefusesStaysOnScreenAndTheNextSaveLands() =
        runTest {
            val disk = Disk(full = true)
            val crashes = mutableListOf<Throwable>()
            val app =
                CoroutineScope(SupervisorJob() + StandardTestDispatcher(testScheduler) + CoroutineExceptionHandler { _, e -> crashes += e })
            val drafts = DraftStore(folder.root, app, io = StandardTestDispatcher(testScheduler), serializer = disk)
            val sessions = sessions(drafts).apply { restore() }
            sessions.signIn { "token-a" }
            val essay = drafts.open(sessions.current!!, "essay:1", EssayDraft.serializer())
            essay.save(EssayDraft("refused"))
            essay.saveDebounced(EssayDraft("refused later"))
            advanceTimeBy(100)
            essay.flush()
            essay.saveDebounced(EssayDraft("refused by the timer"))
            advanceUntilIdle()
            assertTrue(drafts.hasUnsaved)
            disk.full = false
            essay.save(EssayDraft("written"))
            assertFalse(drafts.hasUnsaved)
            assertEquals(emptyList<Throwable>(), crashes)
            assertEquals(EssayDraft("written"), essay.value.first())
        }

    @Test
    fun aGuestWhoSignsInOnAFullDiskKeepsEveryDraftAndTheAccountGetsThemOnceTheresRoom() =
        runTest {
            val disk = Disk(full = false)
            val main = CoroutineScope(SupervisorJob() + StandardTestDispatcher(testScheduler))
            val launch = { DraftStore(folder.root, main, io = StandardTestDispatcher(testScheduler), serializer = disk) }
            val credentials = MemoryCredentials()
            val essays = EssayDraft.serializer()
            val drafts = launch()
            val sessions = SessionStore(api, credentials, drafts, { _, _ -> }, {}).apply { restore() }
            sessions.signIn { "token-a" }
            drafts.open(sessions.current!!, "essay:account", essays).save(EssayDraft("the account's"))
            sessions.signOut()
            sessions.signIn(asGuest = true) { "guest" }
            drafts.open(sessions.current!!, "essay:guest", essays).save(EssayDraft("the guest's"))

            disk.full = true
            assertEquals(SignInResult.SignedIn, sessions.signIn { "token-a" })
            assertEquals(EssayDraft("the account's"), drafts.open(sessions.current!!, "essay:account", essays).value.first())
            assertEquals(EssayDraft("the guest's"), drafts.open(sessions.current!!, "essay:guest", essays).value.first())

            sessions.signOut()
            val next = launch()
            val reopened = SessionStore(api, credentials, next, { _, _ -> }, {}).apply { restore() }
            reopened.signIn { "token-a" }
            val account = reopened.current!!
            assertEquals(EssayDraft("the guest's"), next.open(account, "essay:guest", essays).value.first())

            disk.full = false
            next.open(account, "essay:new", essays).save(EssayDraft("written since"))
            assertEquals(EssayDraft("the account's"), next.open(account, "essay:account", essays).value.first())
            assertEquals(EssayDraft("the guest's"), next.open(account, "essay:guest", essays).value.first())
            assertEquals(EssayDraft("written since"), next.open(account, "essay:new", essays).value.first())
            assertEquals(listOf("$ANA.json"), folder.root.list()?.toList())
        }

    @Test
    fun aDraftWritesItsFileOffTheMainThread() =
        runTest {
            val mainThread = Thread.currentThread()
            val io = Executors.newSingleThreadExecutor { Thread(it, "drafts-io") }.asCoroutineDispatcher()
            val fileThreads = mutableSetOf<Thread>()
            val recording =
                object : Serializer<LearnerDrafts> {
                    private val wrapped = DraftStore.LearnerDraftsSerializer
                    override val defaultValue = wrapped.defaultValue

                    override suspend fun readFrom(input: InputStream) =
                        wrapped.readFrom(input).also { fileThreads += Thread.currentThread() }

                    override suspend fun writeTo(
                        t: LearnerDrafts,
                        output: OutputStream,
                    ) {
                        fileThreads += Thread.currentThread()
                        wrapped.writeTo(t, output)
                    }
                }
            val main = CoroutineScope(SupervisorJob() + StandardTestDispatcher(testScheduler))
            val drafts = DraftStore(folder.root, main, io = io, serializer = recording)
            val sessions = sessions(drafts).apply { restore() }
            sessions.signIn { "token-a" }
            val essay = drafts.open(sessions.current!!, "essay:1", EssayDraft.serializer())
            essay.save(EssayDraft("written on IO"))
            essay.saveDebounced(EssayDraft("debounced on IO"))
            advanceTimeBy(600)
            essay.flush()
            assertEquals(EssayDraft("debounced on IO"), essay.value.first { it?.text == "debounced on IO" })
            sessions.signOut()
            io.close()

            assertTrue(fileThreads.isNotEmpty())
            assertFalse(mainThread in fileThreads)
        }

    private class Disk(
        var full: Boolean,
    ) : Serializer<LearnerDrafts> {
        private val wrapped = DraftStore.LearnerDraftsSerializer
        override val defaultValue = wrapped.defaultValue

        override suspend fun readFrom(input: InputStream) = wrapped.readFrom(input)

        override suspend fun writeTo(
            t: LearnerDrafts,
            output: OutputStream,
        ) {
            if (full) throw IOException("No space left on device")
            wrapped.writeTo(t, output)
        }
    }

    private class HeldDispatcher(
        private val next: CoroutineDispatcher,
    ) : CoroutineDispatcher() {
        var held = false
        private val queued = mutableListOf<Pair<CoroutineContext, Runnable>>()

        override fun dispatch(
            context: CoroutineContext,
            block: Runnable,
        ) {
            if (held) queued += context to block else next.dispatch(context, block)
        }

        fun release() {
            held = false
            queued.forEach { (context, block) -> next.dispatch(context, block) }
            queued.clear()
        }
    }
}
