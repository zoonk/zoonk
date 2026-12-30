package com.zoonk.android.feature.reminders

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DraftStore
import com.zoonk.android.data.DraftsChange
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.value
import com.zoonk.api.models.PushPlatform
import com.zoonk.api.models.StudyReminder
import com.zoonk.api.models.StudyReminderEmail
import com.zoonk.api.models.StudyReminderOfferClaim
import com.zoonk.api.models.StudyReminderPhone
import com.zoonk.api.models.StudyReminderPush
import com.zoonk.api.models.StudyReminderPushPhone
import com.zoonk.api.models.StudyReminderUpdate
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith

private val ana = AuthenticatedSession("ana", "token-a", "local-a")
private val bia = AuthenticatedSession("bia", "token-b", "local-b")

private fun reminder(
    phone: String? = null,
    pushOn: Boolean = false,
    time: String = "19:00",
) = StudyReminder(
    email = StudyReminderEmail(address = "ana@zoonk.test", on = false),
    push = StudyReminderPush(on = pushOn, phone = phone?.let { StudyReminderPushPhone("Pixel 9", PushPlatform.ANDROID, it) }),
    quiet = false,
    time = time,
    timeZone = "America/Sao_Paulo",
)

private class FakeReminderApi(
    var saved: StudyReminder = reminder(),
) : StudyReminderApi {
    val calls = mutableListOf<String>()
    var refuse: String? = null
    var selectGate: CompletableDeferred<Unit>? = null

    override suspend fun reminder(session: AuthenticatedSession) = saved

    override suspend fun update(
        session: AuthenticatedSession,
        update: StudyReminderUpdate,
    ): StudyReminder {
        calls += "update pushOn=${update.pushOn} emailOn=${update.emailOn} time=${update.time} ${update.locale.value}"
        if (refuse == "update") throw ApiException(ApiError.Unavailable)
        saved = saved.copy(push = saved.push.copy(on = update.pushOn ?: saved.push.on), time = update.time ?: saved.time)
        return saved
    }

    override suspend fun claimOffer(
        session: AuthenticatedSession,
        claim: StudyReminderOfferClaim,
    ) = true

    override suspend fun selectPhone(
        session: AuthenticatedSession,
        phone: StudyReminderPhone,
    ): StudyReminder {
        calls += "select ${phone.token} ${phone.label} ${phone.platform.value} ${phone.locale.value}"
        selectGate?.await()
        if (refuse == "select") throw ApiException(ApiError.Network)
        saved = saved.copy(push = saved.push.copy(phone = StudyReminderPushPhone(phone.label, phone.platform, phone.token)))
        return saved
    }
}

private class FakePush(
    override var token: String? = null,
    private val registers: String? = "fid-1",
) : PushAddress {
    override val label = "Pixel 9"
    var registering: CompletableDeferred<Unit>? = null

    override suspend fun register(): String? {
        registering?.await()
        return registers
    }

    override suspend fun save(token: String) {
        this.token = token
    }
}

@OptIn(ExperimentalCoroutinesApi::class)
@RunWith(AndroidJUnit4::class)
class StudyReminderStoreTest {
    private val api = FakeReminderApi()
    private val sessions = FakeSession(ana)

    @get:Rule
    val folder = TemporaryFolder()

    private lateinit var drafts: DraftStore

    /** A second store is the app opened again: the first one's drafts are closed. */
    private suspend fun TestScope.store(push: PushAddress): StudyReminderStore {
        val app = CoroutineScope(SupervisorJob() + StandardTestDispatcher(testScheduler))
        if (::drafts.isInitialized) drafts.follow { DraftsChange(next = null) }
        drafts = DraftStore(folder.root, app, io = StandardTestDispatcher(testScheduler))
        drafts.follow { DraftsChange(next = sessions.current?.accountId) }
        return StudyReminderStore(api, AppCache(sessions, app), push, sessions, drafts, language = { "pt" })
    }

    private val remindMe = listOf("select fid-1 Pixel 9 android pt", "update pushOn=true emailOn=null time=20:30 pt")

    @Test
    fun `remind me selects this phone, then turns push on at the chosen time`() =
        runTest {
            val push = FakePush()
            val store = store(push)

            store.turnOnPush("20:30")
            advanceUntilIdle()

            assertEquals(remindMe, api.calls)
            assertEquals(reminder(phone = "fid-1", pushOn = true, time = "20:30"), store.reminder.state.value.value)
            assertEquals("fid-1", push.token)
        }

    @Test
    fun `a reminder asked for without a token shows at once and turns on when the app opens again`() =
        runTest {
            val offline = FakePush(registers = null)
            val closed = store(offline)
            closed.reminder.load()

            closed.turnOnPush("20:30")
            advanceUntilIdle()

            assertEquals(emptyList<String>(), api.calls)
            val shown = closed.reminder.state.value.value!!
            assertTrue(shown.push.on && shown.time == "20:30" && closed.isThisPhone(shown))

            store(FakePush()).finishPush()

            assertEquals(remindMe, api.calls)
        }

    @Test
    fun `a reminder that didn't save is sent again`() =
        runTest {
            val store = store(FakePush())
            api.refuse = "update"
            store.turnOnPush("20:30")
            advanceUntilIdle()
            api.refuse = null

            store.finishPush()
            store.finishPush()

            assertEquals("once it saved, nothing is left to send", remindMe + remindMe, api.calls)
            assertTrue(api.saved.push.on)
        }

    @Test
    fun `a guest who signs up before the token arrives keeps the reminder`() =
        runTest {
            val push = FakePush().apply { registering = CompletableDeferred() }
            val store = store(push)
            store.turnOnPush("20:30")
            runCurrent()

            drafts.follow {
                sessions.session = bia
                DraftsChange(next = bia.accountId, moveFrom = ana.accountId)
            }
            push.registering?.complete(Unit)
            advanceUntilIdle()

            assertEquals(remindMe, api.calls)
        }

    @Test
    fun `push setup writes nothing for a learner who wasn't the one who asked`() =
        runTest {
            val push = FakePush().apply { registering = CompletableDeferred() }
            val store = store(push)
            store.turnOnPush("20:30")
            runCurrent()

            drafts.follow {
                sessions.session = bia
                DraftsChange(next = bia.accountId)
            }
            push.registering?.complete(Unit)
            advanceUntilIdle()

            assertEquals(emptyList<String>(), api.calls)
        }

    @Test
    fun `a new token takes over only when the old one was the learner's phone`() =
        runTest {
            api.saved = reminder(phone = "fid-other", pushOn = true)
            store(FakePush(token = "fid-1")).follow("fid-2")
            assertEquals(emptyList<String>(), api.calls)

            api.saved = reminder(phone = "fid-1", pushOn = true)
            store(FakePush(token = "fid-1")).follow("fid-2")
            assertEquals(listOf("select fid-2 Pixel 9 android pt"), api.calls)
        }

    @Test
    fun `turning push off while this phone is being selected keeps it off`() =
        runTest {
            val selected = CompletableDeferred<Unit>()
            api.selectGate = selected
            val store = store(FakePush())

            store.turnOnPush()
            runCurrent()
            store.update(pushOn = false)
            selected.complete(Unit)
            advanceUntilIdle()

            assertFalse("Last action was Push off; requests: ${api.calls}", api.saved.push.on)
        }

    @Test
    fun `a new token that didn't save is sent again at the next registration`() =
        runTest {
            val context = ApplicationProvider.getApplicationContext<Context>()
            context
                .getSharedPreferences("push", Context.MODE_PRIVATE)
                .edit()
                .clear()
                .commit()
            val push = FirebasePush(context, backgroundScope)
            push.save("fid-old")
            api.saved = reminder(phone = "fid-old", pushOn = true)
            val store = store(push)

            // What ReminderMessagingService.onRegistered does with each callback.
            api.refuse = "select"
            store.follow("fid-new")
            assertEquals("A failed upload keeps the token the server has, so the next callback tries again", "fid-old", push.token)
            api.refuse = null
            store.follow("fid-new")

            assertEquals(
                "fid-new",
                api.saved.push.phone
                    ?.token,
            )
            assertEquals("fid-new", push.token)
        }
}
