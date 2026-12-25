package com.zoonk.schools.app

import android.content.Context
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.ProcessLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import com.zoonk.android.app.AppSnackbars
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.ClientVersion
import com.zoonk.android.data.PrivateImages
import com.zoonk.android.data.SealedFile
import com.zoonk.android.data.SealedFolder
import com.zoonk.android.data.apiHttpClient
import com.zoonk.android.data.imageLoader
import com.zoonk.android.data.networkAvailable
import com.zoonk.android.data.reachesLocalApi
import com.zoonk.android.feature.audio.AudioOutput
import com.zoonk.android.feature.audio.ExoAudioOutput
import com.zoonk.android.feature.audio.Sounds
import com.zoonk.android.feature.feedback.FeedbackSender
import com.zoonk.schools.data.AttendanceStore
import com.zoonk.schools.data.ClassesStore
import com.zoonk.schools.data.FamilyMessages
import com.zoonk.schools.data.FamilyStore
import com.zoonk.schools.data.KeptDay
import com.zoonk.schools.data.KeptThings
import com.zoonk.schools.data.LinkedMessage
import com.zoonk.schools.data.LiveAttendanceApi
import com.zoonk.schools.data.LiveFamilyApi
import com.zoonk.schools.data.LiveFamilyMessagesApi
import com.zoonk.schools.data.LiveHelpApi
import com.zoonk.schools.data.LiveSchoolSessionApi
import com.zoonk.schools.data.LiveTalksApi
import com.zoonk.schools.data.LiveTodayApi
import com.zoonk.schools.data.LiveWaysIn
import com.zoonk.schools.data.NOTHING_SENT
import com.zoonk.schools.data.RollKind
import com.zoonk.schools.data.RoomKind
import com.zoonk.schools.data.RoomPlace
import com.zoonk.schools.data.RoomStore
import com.zoonk.schools.data.SchoolSessionState
import com.zoonk.schools.data.SchoolSessions
import com.zoonk.schools.data.SchoolsClients
import com.zoonk.schools.data.SealedKeptFiles
import com.zoonk.schools.data.SealedPeople
import com.zoonk.schools.data.SecondStep
import com.zoonk.schools.data.SheetKind
import com.zoonk.schools.data.TalksStore
import com.zoonk.schools.data.TestsStore
import com.zoonk.schools.data.TodayStore
import com.zoonk.schools.data.WaitingChanges
import com.zoonk.schools.data.WaysIn
import com.zoonk.schools.data.WritingStore
import com.zoonk.schools.data.daysAt
import com.zoonk.schools.files.PaperFiles
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch
import okhttp3.HttpUrl.Companion.toHttpUrl
import java.io.IOException
import java.time.Instant
import kotlin.time.Duration.Companion.seconds

/** Everything that lives as long as the app, wired once. A session's end reaches each part that holds something of a person's. */
class SchoolsContainer(
    context: Context,
    apiBaseUrl: String,
    /** Which build asks, such as `android-school/1.0.0`. Null in a debug build, which says nothing. */
    client: String?,
) {
    val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    val snackbars = AppSnackbars()
    val secondStep = SecondStep()
    private val apiRoot = "$apiBaseUrl/v1/".toHttpUrl()
    private val http =
        apiHttpClient {
            reachesLocalApi()
            addNetworkInterceptor(ClientVersion(apiRoot, client, onAnswer = {}))
        }
    private val api = SchoolsClients(apiRoot, http, secondStep)
    val papers = PaperFiles(context)
    val images = PrivateImages(api.baseUrl, imageLoader(context, api.http))

    val sessions: SchoolSessions =
        SchoolSessions(
            api = LiveSchoolSessionApi(api),
            file = SealedPeople(context),
            scope = scope,
            onChange = { cache.followSession() },
            onLeft = {
                images.forget(it)
                papers.forget()
                scope.launch { forgetCopies(it.accountId) }
            },
        )
    val cache = AppCache(sessions, scope)

    val waysIn: WaysIn = LiveWaysIn(api)
    val help = FeedbackSender(LiveHelpApi(api) { (sessions.state.value as? SchoolSessionState.SignedIn)?.here?.school?.id }, sessions)
    val today = TodayStore(LiveTodayApi(api), cache)

    val classes = ClassesStore(api, cache)
    val writing = WritingStore(api, cache)
    val talks = TalksStore(LiveTalksApi(api), cache)
    val family = FamilyStore(LiveFamilyApi(api), cache)
    val familyMessages = FamilyMessages(LiveFamilyMessagesApi(api), cache)

    /** With a client of its own, so the link goes with the message. */
    fun openLink(link: String): LinkedMessage = LinkedMessage(link, LiveFamilyMessagesApi(SchoolsClients(apiRoot, http, secondStep)), scope)

    /** One sound at a time, for the whole app. */
    val sound: AudioOutput = ExoAudioOutput(context)

    private val attendanceApi = LiveAttendanceApi(api)
    private val rollKind: RollKind =
        RollKind(attendanceApi) { input, saved ->
            attendance.settle(input, saved)
            scope.launch { keptDay.renew(isChanged = true) }
        }

    private val roomKind = RoomKind(api)
    private val sheetKind: SheetKind = SheetKind(api, onSaved = { tests.settle() })

    private val kept: KeptThings = KeptThings(SealedKeptFiles(SealedFolder(context, "kept", KEPT_SEAL)))
    val waiting: WaitingChanges =
        WaitingChanges(
            kinds = listOf(rollKind, roomKind, sheetKind),
            kept,
            sessions,
            scope,
            onWaiting = { SendWaitingJob.follow(context, it) },
        )
    private val keptDay: KeptDay =
        KeptDay(
            { session -> api.ask(session) { tasks.openKeptDay(NOTHING_SENT) }.data },
            kept,
            sessions,
            today,
            onRenewed = { day ->
                val days = day.today.schools.daysAt(Instant.now())
                room.keepReady(
                    buildMap {
                        for (meeting in day.today.meetings) {
                            val subject = meeting.classSubjectId ?: continue
                            put(RoomPlace(meeting.classId, subject), days[meeting.schoolId] ?: continue)
                        }
                    },
                )
            },
        )
    val attendance: AttendanceStore = AttendanceStore(attendanceApi, cache, today, waiting, rollKind, keptRolls = { keptDay.rolls })
    val room: RoomStore = RoomStore(api, cache, kept, waiting, roomKind, scope, keptDay::dayOf)

    val tests: TestsStore = TestsStore(api, cache, kept, waiting, sheetKind)
    val sounds = Sounds(context, isTalking = { false })

    init {
        scope.launch(Dispatchers.IO) { papers.forget() }
        scope.launch { waiting.load() }
        scope.launch {
            sessions.restore()
            launch {
                sessions.state.map { sessions.current }.distinctUntilChanged().collectLatest {
                    waiting.send()
                    keptDay.restore()
                    keptDay.renew()
                }
            }
            ProcessLifecycleOwner.get().repeatOnLifecycle(Lifecycle.State.STARTED) {
                sessions.askAgain()
                launch {
                    networkAvailable(context).collect {
                        waiting.send()
                        cache.readFailedAgain()
                        keptDay.renew()
                    }
                }
                while (true) {
                    delay(TRY_AGAIN)
                    waiting.send()
                }
            }
        }
    }

    private suspend fun forgetCopies(accountId: String) =
        try {
            kept.forgetCopiesOf(accountId)
        } catch (_: IOException) {
            // They're gone within two days.
        }

    private companion object {
        /** A line that says it's there and carries nothing never says when it's back. */
        val TRY_AGAIN = 20.seconds

        val KEPT_SEAL =
            SealedFile.Seal(
                masterKey = "android-keystore://zoonk_school_kept_key",
                keyset = "kept_keyset",
                preferences = "zoonk_school_kept_keyset",
                associatedData = "zoonk-school-kept",
            )
    }
}
