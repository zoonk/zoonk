package com.zoonk.android.data

import androidx.datastore.core.Serializer
import kotlinx.coroutines.CoroutineExceptionHandler
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.asCoroutineDispatcher
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream
import java.util.concurrent.Executors

/** What a draft does with the disk under it. */
@OptIn(ExperimentalCoroutinesApi::class)
class DraftStoreDiskTest {
    @get:Rule
    val folder = TemporaryFolder()

    @Serializable
    data class EssayDraft(
        val text: String,
    )

    @Test
    fun aDraftTheDiskRefusesStaysOnScreenAndTheNextSaveLands() =
        runTest {
            var full = true
            val disk =
                object : Serializer<LearnerDrafts> {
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
            val crashes = mutableListOf<Throwable>()
            val app =
                CoroutineScope(SupervisorJob() + StandardTestDispatcher(testScheduler) + CoroutineExceptionHandler { _, e -> crashes += e })
            val drafts = DraftStore(folder.root, app, io = StandardTestDispatcher(testScheduler), serializer = disk)
            drafts.follow { DraftsChange(next = ANA) }
            val essay = drafts.open(AuthenticatedSession(ANA, "token-a", "local-a"), "essay:1", EssayDraft.serializer())
            essay.save(EssayDraft("refused"))
            essay.saveDebounced(EssayDraft("refused later"))
            advanceTimeBy(100)
            essay.flush()
            essay.saveDebounced(EssayDraft("refused by the timer"))
            advanceUntilIdle()
            assertTrue(drafts.hasUnsaved)
            full = false
            essay.save(EssayDraft("written"))
            assertFalse(drafts.hasUnsaved)
            assertEquals(emptyList<Throwable>(), crashes)
            assertEquals(EssayDraft("written"), essay.value.first())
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
            drafts.follow { DraftsChange(next = ANA) }
            val essay = drafts.open(AuthenticatedSession(ANA, "token-a", "local-a"), "essay:1", EssayDraft.serializer())
            essay.save(EssayDraft("written on IO"))
            essay.saveDebounced(EssayDraft("debounced on IO"))
            advanceTimeBy(600)
            essay.flush()
            assertEquals(EssayDraft("debounced on IO"), essay.value.first { it?.text == "debounced on IO" })
            drafts.follow { DraftsChange(next = null) }
            io.close()

            assertTrue(fileThreads.isNotEmpty())
            assertFalse(mainThread in fileThreads)
            assertTrue(Json.parseToJsonElement(File(folder.root, "$ANA.json").readText()).toString().isNotEmpty())
        }
}
