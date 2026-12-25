package com.zoonk.schools.student.work

import android.content.Context
import android.content.ContextWrapper
import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.runtime.snapshots.Snapshot
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DraftStore
import com.zoonk.android.data.DraftsChange
import com.zoonk.android.data.SessionKind
import com.zoonk.api.ApiJson
import com.zoonk.schools.api.models.SeeHandInOutput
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
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

private const val WORK = "00000000-0000-4000-8000-0000000000c1"

private class FakeOwnWork : OwnWorkApi {
    var text = ""
    var isOffline = false

    fun task(): SeeHandInOutput =
        ApiJson.decodeFromString(
            """{"accepts":["text"],"files":[],"isYearOpen":true,"prompt":"","readFor":null,"reply":null,"state":"open",
                "languages":["en"],"subjectKey":"science","subjectName":{"en":"Science"},"text":"$text","texts":[],"title":"Water","workId":null}""",
        )

    override suspend fun work(
        session: AuthenticatedSession,
        assignmentId: String,
    ) = OwnWork.ToHandIn(task())

    override suspend fun keepDraft(
        session: AuthenticatedSession,
        assignmentId: String,
        text: String,
        pasted: Boolean,
    ) {
        if (isOffline) throw ApiException(ApiError.Network)
        this.text = text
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
        pasted: Boolean,
    ) = error("Not asked")

    override suspend fun takeBack(
        session: AuthenticatedSession,
        workId: String,
    ) = error("Not asked")

    override suspend fun readPhoto(
        session: AuthenticatedSession,
        workId: String,
        name: String,
    ): String = error("Not asked")
}

private class NoPhone : ContextWrapper(null) {
    override fun getApplicationContext(): Context = this
}

@OptIn(ExperimentalCoroutinesApi::class)
class HandInViewModelTest {
    @get:Rule
    val folder = TemporaryFolder()
    private val api = FakeOwnWork()

    @Before
    fun setMain() = Dispatchers.setMain(UnconfinedTestDispatcher())

    @After
    fun resetMain() = Dispatchers.resetMain()

    private fun phone(use: suspend TestScope.(open: suspend () -> HandInViewModel) -> Unit) =
        runTest(UnconfinedTestDispatcher()) {
            val people = FakeSessionApi(mutableMapOf("ana" to who("student", "Ana", "a")))
            val sessions = SchoolSessions(people, MemoryPeople(), backgroundScope, onChange = {}, onLeft = {}).apply { restore() }
            sessions.open(NewSession("ana", SessionKind.School))
            val drafts = DraftStore(folder.root, backgroundScope, io = UnconfinedTestDispatcher(testScheduler))
            drafts.follow { DraftsChange(next = sessions.current?.accountId) }
            val store = OwnWorkStore(api, AppCache(sessions, backgroundScope))
            use { HandInViewModel(NoPhone(), WORK, store, drafts, sessions).also { it.take(api.task()) } }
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
    fun `what they wrote on another device since is never written over by this phone`() =
        phone { open ->
            val model = open()
            type(model, "Rain falls.", wait = 700)
            // Back, before the school had it.
            model.pause()
            assertEquals("Rain falls.", api.text)

            api.text = "Rain falls. Then it runs to the sea."
            val again = open()
            assertEquals(api.text, again.text.text.toString())
            advanceTimeBy(5_000)
            assertEquals("Rain falls. Then it runs to the sea.", api.text)
        }

    @Test
    fun `what they wrote with no signal is still there, and goes once there is one`() =
        phone { open ->
            val model = open()
            type(model, "Rain falls.", wait = 2_000)
            api.isOffline = true
            type(model, "Rain falls. It runs.", wait = 2_000)

            api.isOffline = false
            val again = open()
            assertEquals("Rain falls. It runs.", again.text.text.toString())
            advanceTimeBy(2_000)
            assertEquals("Rain falls. It runs.", api.text)
        }
}
