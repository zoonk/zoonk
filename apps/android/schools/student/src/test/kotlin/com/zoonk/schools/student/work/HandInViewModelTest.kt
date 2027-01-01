package com.zoonk.schools.student.work

import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.runtime.snapshots.Snapshot
import androidx.compose.ui.text.TextRange
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DraftStore
import com.zoonk.android.data.DraftsChange
import com.zoonk.android.data.SessionKind
import com.zoonk.api.ApiJson
import com.zoonk.schools.api.models.SeeHandInOutput
import com.zoonk.schools.api.models.SeeHandInOutput.State
import com.zoonk.schools.api.models.SendWorkFileOutput
import com.zoonk.schools.api.models.WorkFile
import com.zoonk.schools.data.FakeSessionApi
import com.zoonk.schools.data.MemoryPeople
import com.zoonk.schools.data.NewSession
import com.zoonk.schools.data.OwnWork
import com.zoonk.schools.data.OwnWorkApi
import com.zoonk.schools.data.OwnWorkStore
import com.zoonk.schools.data.SchoolSessions
import com.zoonk.schools.data.who
import com.zoonk.schools.files.FileToSend
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

private const val WORK = "00000000-0000-4000-8000-0000000000c1"

private const val OLD = "Rain falls."
private const val NEWER = "Rain falls. Then it runs to the sea."

/** Why it was turned down, with what's there now. */
private fun refused(
    reason: String,
    now: SeeHandInOutput? = null,
): ApiException {
    val there = now?.let { ApiJson.encodeToJsonElement(SeeHandInOutput.serializer(), it) }
    val details = JsonObject(listOfNotNull("reason" to JsonPrimitive(reason), there?.let { "now" to it }).toMap())
    return ApiException(ApiError.Unavailable, code = "REFUSED", status = 409, details = details)
}

private class FakeOwnWork : OwnWorkApi {
    var text = ""
    var isHandedIn = false
    var isOffline = false

    /** What they send gets there, and nobody hears so. */
    var losesReplies = false

    /** Holds each save on its way until it's completed. */
    var line: CompletableDeferred<Unit>? = null

    /** Whose saves came. */
    val savedBy = mutableListOf<String>()

    /** Runs while a save is on its way back. */
    var whenAsked: () -> Unit = {}

    fun task(text: String = this.text): SeeHandInOutput =
        ApiJson.decodeFromString(
            """{"accepts":["text"],"files":[],"isYearOpen":true,"prompt":"","readFor":null,"reply":null,
                "state":"${if (isHandedIn) "handedIn" else "open"}","languages":["en"],"subjectKey":"science",
                "subjectName":{"en":"Science"},"text":${JsonPrimitive(
                text,
            )},"texts":[],"title":"Water","today":"2026-12-24","workId":"$WORK"}""",
        )

    override suspend fun work(
        session: AuthenticatedSession,
        assignmentId: String,
    ) = OwnWork.ToHandIn(task())

    private fun knows(
        text: String,
        over: List<String>,
    ) = this.text in over || text.startsWith(this.text)

    /** The school's own rule, short: what it doesn't know of stays, and what's new here goes after it. */
    override suspend fun keepDraft(
        session: AuthenticatedSession,
        assignmentId: String,
        text: String,
        over: List<String>,
        pasted: Boolean,
    ): String {
        savedBy += session.accountId
        line?.await()
        if (isOffline) throw ApiException(ApiError.Network)
        if (isHandedIn) throw refused("handedIn", now = task())
        if (knows(text, over)) {
            this.text = text
        } else {
            val had = over.first()
            val added = over.drop(1).map { "\n\n" + it.removePrefix(had).trim() }.firstOrNull(this.text::endsWith)
            val theirs = this.text.removeSuffix(added.orEmpty())
            this.text = listOf(theirs, text.removePrefix(had).trim()).filter(String::isNotEmpty).joinToString("\n\n")
        }
        val kept = this.text
        whenAsked()
        if (losesReplies) throw ApiException(ApiError.Network)
        return kept
    }

    override suspend fun send(
        session: AuthenticatedSession,
        assignmentId: String,
        file: FileToSend,
    ): SendWorkFileOutput = error("Not asked")

    override suspend fun remove(
        session: AuthenticatedSession,
        assignmentId: String,
        name: String,
    ): List<WorkFile> = error("Not asked")

    override suspend fun handIn(
        session: AuthenticatedSession,
        assignmentId: String,
        text: String?,
        over: List<String>,
        pasted: Boolean,
    ) {
        if (!knows(text.orEmpty(), over)) throw refused("changed")
        this.text = text.orEmpty()
        isHandedIn = true
    }

    override suspend fun takeBack(
        session: AuthenticatedSession,
        workId: String,
    ) {
        isHandedIn = false
    }

    override suspend fun readPhoto(
        session: AuthenticatedSession,
        workId: String,
        name: String,
    ): String = error("Not asked")
}

@OptIn(ExperimentalCoroutinesApi::class)
class HandInViewModelTest {
    @get:Rule
    val folder = TemporaryFolder()
    private val api = FakeOwnWork()
    private lateinit var sessions: SchoolSessions

    @Before
    fun setMain() = Dispatchers.setMain(UnconfinedTestDispatcher())

    @After
    fun resetMain() = Dispatchers.resetMain()

    private fun phone(use: suspend TestScope.(open: suspend (read: String?) -> HandInViewModel) -> Unit) =
        runTest(UnconfinedTestDispatcher()) {
            val people = FakeSessionApi(mutableMapOf("ana" to who("student", "Ana", "a"), "bia" to who("student", "Bia", "b")))
            sessions = SchoolSessions(people, MemoryPeople(), backgroundScope, onChange = {}, onLeft = {}).apply { restore() }
            sessions.open(NewSession("ana", SessionKind.School))
            val drafts = DraftStore(folder.root, backgroundScope, io = UnconfinedTestDispatcher(testScheduler))
            drafts.follow { DraftsChange(next = sessions.current?.accountId) }
            val store = OwnWorkStore(api, AppCache(sessions, backgroundScope))
            use { read ->
                HandInViewModel({ null }, WORK, store, drafts, sessions).also {
                    it.take(api.task(read ?: api.text))
                    Snapshot.sendApplyNotifications()
                }
            }
        }

    private fun TestScope.type(
        model: HandInViewModel,
        words: String,
        wait: Long,
    ) {
        model.text.setTextAndPlaceCursorAtEnd(words)
        Snapshot.sendApplyNotifications()
        advanceTimeBy(wait)
    }

    @Test
    fun `a returned page waits for another try before it can go back to the teacher`() =
        phone { open ->
            val model = open(OLD)
            val reply =
                api.task(OLD).copy(
                    reply = ApiJson.decodeFromString("""{"again":true,"from":null,"points":[],"text":"Rain","words":"Which day?"}"""),
                )
            model.take(reply)
            assertTrue(model.readingReply)
            assertFalse(model.mayHandIn)
            model.tryAgain()
            model.take(reply)
            assertTrue(model.mayHandIn)
            assertEquals(OLD, model.text.text.toString())
            model.take(reply.copy(reply = reply.reply?.copy(words = "And where?")))
            assertTrue(model.readingReply)
        }

    @Test
    fun `a page left open joins what they wrote on another device since`() =
        phone { open ->
            val model = open(OLD)
            api.text = NEWER
            type(model, "$OLD Oh.", wait = 2_000)
            assertEquals("$NEWER\n\nOh.", api.text)
            assertEquals(api.text, model.text.text.toString())

            type(model, "${api.text} So.", wait = 2_000)
            assertEquals("$NEWER\n\nOh. So.", api.text)
        }

    @Test
    fun `the cursor stays where they are writing when more is put in above`() =
        phone { open ->
            val model = open(OLD)
            api.text = NEWER
            model.text.edit {
                replace(0, length, "$OLD Oh no.")
                selection = TextRange(length - " no.".length)
            }
            Snapshot.sendApplyNotifications()
            advanceTimeBy(2_000)
            assertEquals("$NEWER\n\nOh no.", model.text.text.toString())
            assertEquals(TextRange("$NEWER\n\nOh".length), model.text.selection)
        }

    @Test
    fun `what they write while a save is on its way goes in once`() =
        phone { open ->
            val model = open(OLD)
            api.text = NEWER
            api.whenAsked = {
                api.whenAsked = {}
                model.text.setTextAndPlaceCursorAtEnd("$OLD Oh no.")
            }
            type(model, "$OLD Oh", wait = 1_300)
            assertEquals("$OLD Oh no.", model.text.text.toString())
            Snapshot.sendApplyNotifications()
            advanceTimeBy(2_000)
            assertEquals("$NEWER\n\nOh no.", api.text)
            assertEquals(api.text, model.text.text.toString())
        }

    @Test
    fun `what they wrote with no signal joins what another device wrote since`() =
        phone { open ->
            val model = open(OLD)
            api.text = OLD
            api.isOffline = true
            type(model, "$OLD Oh.", wait = 2_000)

            api.isOffline = false
            api.text = NEWER
            val again = open(OLD)
            advanceTimeBy(2_000)
            assertEquals("$NEWER\n\nOh.", api.text)
            assertEquals(api.text, again.text.text.toString())
        }

    @Test
    fun `words written after a save whose reply was lost are still there`() =
        phone { open ->
            val model = open(null)
            api.losesReplies = true
            type(model, "Rain fals.", wait = 2_000)
            api.isOffline = true
            type(model, NEWER, wait = 2_000)

            api.losesReplies = false
            api.isOffline = false
            val again = open(null)
            advanceTimeBy(2_000)
            assertEquals(NEWER, again.text.text.toString())
            assertEquals(NEWER, api.text)
        }

    @Test
    fun `an old page shows the newer words before anything is handed in`() =
        phone { open ->
            val model = open(OLD)
            api.text = NEWER
            model.handIn()
            advanceTimeBy(100)
            assertEquals(NEWER, model.text.text.toString())
            assertTrue(model.isOpen)

            model.handIn()
            advanceTimeBy(100)
            assertEquals(State.HANDED_IN, model.task?.state)
            assertEquals(NEWER, api.text)
        }

    @Test
    fun `what another device handed in is shown, and the words here wait for them to change it`() =
        phone { open ->
            val model = open(OLD)
            api.text = NEWER
            api.isHandedIn = true
            type(model, "$OLD Oh.", wait = 2_000)
            assertEquals(State.HANDED_IN, model.task?.state)
            assertEquals(NEWER, model.task?.text)

            model.takeBack()
            advanceTimeBy(2_000)
            assertEquals("$NEWER\n\nOh.", model.text.text.toString())
            assertEquals(api.text, model.text.text.toString())
        }

    @Test
    fun `a save that waited its turn never goes out as the next student`() =
        phone { open ->
            val model = open(OLD)
            val ana = sessions.current!!.accountId
            api.text = OLD
            val line = CompletableDeferred<Unit>()
            api.line = line
            type(model, "$OLD Oh.", wait = 2_000)
            type(model, "$OLD Oh no.", wait = 2_000)

            sessions.open(NewSession("bia", SessionKind.School))
            assertNotEquals(ana, sessions.current!!.accountId)
            line.complete(Unit)
            advanceTimeBy(5_000)
            assertEquals(listOf(ana), api.savedBy)
        }
}
