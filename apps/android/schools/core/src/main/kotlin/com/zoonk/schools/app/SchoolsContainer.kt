package com.zoonk.schools.app

import android.content.Context
import android.os.SystemClock
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.ProcessLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import com.zoonk.android.app.AppSnackbars
import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.ClientVersion
import com.zoonk.android.data.DraftStore
import com.zoonk.android.data.DraftsChange
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.PrivateImages
import com.zoonk.android.data.SealedFile
import com.zoonk.android.data.SealedFolder
import com.zoonk.android.data.apiHttpClient
import com.zoonk.android.data.imageLoader
import com.zoonk.android.data.networkAvailable
import com.zoonk.android.data.reachesLocalApi
import com.zoonk.android.data.shownLanguage
import com.zoonk.android.feature.activities.code.CodeRunUpdate
import com.zoonk.android.feature.activities.code.CodeRuns
import com.zoonk.android.feature.activities.code.CodeSandbox
import com.zoonk.android.feature.audio.AudioOutput
import com.zoonk.android.feature.audio.ExoAudioOutput
import com.zoonk.android.feature.audio.Sounds
import com.zoonk.android.feature.audio.SpeechPlayer
import com.zoonk.android.feature.audio.SpeechState
import com.zoonk.android.feature.audio.VoiceFiles
import com.zoonk.android.feature.feedback.FeedbackSender
import com.zoonk.android.feature.maps.BaseMapStore
import com.zoonk.android.feature.onboarding.cameraFolder
import com.zoonk.android.feature.player.TodayChoices
import com.zoonk.schools.data.AttendanceStore
import com.zoonk.schools.data.ClassesStore
import com.zoonk.schools.data.FamilyMessages
import com.zoonk.schools.data.FamilyStore
import com.zoonk.schools.data.GivenLessonStore
import com.zoonk.schools.data.KeptDay
import com.zoonk.schools.data.KeptOwnDay
import com.zoonk.schools.data.KeptThings
import com.zoonk.schools.data.LinkedMessage
import com.zoonk.schools.data.LiveAttendanceApi
import com.zoonk.schools.data.LiveFamilyApi
import com.zoonk.schools.data.LiveFamilyMessagesApi
import com.zoonk.schools.data.LiveGivenLessonApi
import com.zoonk.schools.data.LiveHelpApi
import com.zoonk.schools.data.LiveOwnTestApi
import com.zoonk.schools.data.LiveOwnWorkApi
import com.zoonk.schools.data.LivePathsApi
import com.zoonk.schools.data.LivePracticeApi
import com.zoonk.schools.data.LiveReadingApi
import com.zoonk.schools.data.LiveSchoolSessionApi
import com.zoonk.schools.data.LiveTalksApi
import com.zoonk.schools.data.LiveTodayApi
import com.zoonk.schools.data.LiveWaysIn
import com.zoonk.schools.data.NOTHING_SENT
import com.zoonk.schools.data.OwnTestStore
import com.zoonk.schools.data.OwnWorkStore
import com.zoonk.schools.data.PathsStore
import com.zoonk.schools.data.PracticeStore
import com.zoonk.schools.data.ReadingStore
import com.zoonk.schools.data.RollKind
import com.zoonk.schools.data.RoomKind
import com.zoonk.schools.data.RoomPlace
import com.zoonk.schools.data.RoomStore
import com.zoonk.schools.data.SchoolSessionState
import com.zoonk.schools.data.SchoolSessions
import com.zoonk.schools.data.SchoolsClients
import com.zoonk.schools.data.SealedKeptFiles
import com.zoonk.schools.data.SealedPeople
import com.zoonk.schools.data.ServerClock
import com.zoonk.schools.data.SheetKind
import com.zoonk.schools.data.StudentStore
import com.zoonk.schools.data.TalksStore
import com.zoonk.schools.data.TestAnswerKind
import com.zoonk.schools.data.TestsStore
import com.zoonk.schools.data.TodayStore
import com.zoonk.schools.data.WaitingChanges
import com.zoonk.schools.data.WaysIn
import com.zoonk.schools.data.WritingStore
import com.zoonk.schools.data.daysAt
import com.zoonk.schools.files.OpenedFiles
import com.zoonk.schools.files.PaperFiles
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import okhttp3.HttpUrl.Companion.toHttpUrl
import java.io.File
import java.io.IOException
import java.time.Instant
import kotlin.time.Duration.Companion.days
import kotlin.time.Duration.Companion.seconds

private const val SCHOOLS = "schools"

/** What a school keeps of its people. Each opens only with the session of whoever may see it. */
private enum class FileFolder(
    val path: String,
) {
    Board("board-photos"),
    Message("message-files"),
    Work("work-files"),
}

/** Everything that lives as long as the app, wired once. A session's end reaches each part that holds something of a person's. */
class SchoolsContainer(
    context: Context,
    apiBaseUrl: String,
    /** Which build asks, such as `android-school/1.0.0`. Null in a debug build, which says nothing. */
    client: String?,
) {
    val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    val snackbars = AppSnackbars()
    private val apiRoot = "$apiBaseUrl/v1/".toHttpUrl()
    private val http =
        apiHttpClient {
            reachesLocalApi()
            addNetworkInterceptor(ClientVersion(apiRoot, client, onAnswer = {}))
        }
    private val api = SchoolsClients(apiRoot, http)
    val papers = PaperFiles(context)
    val images = PrivateImages(api.baseUrl, imageLoader(context, http), listOf("files") + FileFolder.entries.map { "$SCHOOLS/${it.path}" })

    val sessions: SchoolSessions =
        SchoolSessions(
            api = LiveSchoolSessionApi(api),
            file = SealedPeople(context),
            scope = scope,
            onChange = {
                cache.followSession()
                followDrafts()
            },
            onLeft = {
                images.forget(it)
                papers.forget()
                voices.forget(it)
                openedFiles.forget(it)
                scope.launch { forgetCopies(it.accountId) }
                scope.launch(Dispatchers.IO) { cameraFolder(context).deleteRecursively() }
            },
        )
    val cache = AppCache(sessions, scope)

    val waysIn: WaysIn = LiveWaysIn(api)
    val help = FeedbackSender(LiveHelpApi(api) { (sessions.state.value as? SchoolSessionState.SignedIn)?.here?.school?.id }, sessions)
    val today = TodayStore(LiveTodayApi(api), cache)

    val classes = ClassesStore(api, cache)
    private val maps = BaseMapStore(cache, ApiClients(apiRoot, api.http))
    val paths = PathsStore(LivePathsApi(api, maps), cache)
    val writing = WritingStore(api, cache)
    val talks = TalksStore(LiveTalksApi(api), cache)
    val family = FamilyStore(LiveFamilyApi(api), cache)
    val familyMessages = FamilyMessages(LiveFamilyMessagesApi(api), cache)

    /** With a client of its own, so the link goes with the message. */
    fun openLink(link: String): LinkedMessage = LinkedMessage(link, LiveFamilyMessagesApi(SchoolsClients(apiRoot, http)), scope)

    /** One sound at a time, for the whole app. */
    val sound: AudioOutput = ExoAudioOutput(context)

    /** What somebody wrote and the school doesn't have yet, sealed and theirs alone. */
    private val draftFiles = File(context.noBackupFilesDir, "drafts")
    val drafts = DraftStore(context, draftFiles, DRAFTS_SEAL, scope)

    val students = StudentStore(api, cache)
    val lessons = GivenLessonStore(LiveGivenLessonApi(api, maps), cache)
    val ownWork = OwnWorkStore(LiveOwnWorkApi(api), cache)
    val openedFiles = OpenedFiles(context, api.http, images::isPrivate, sessions)

    /** What a student handed in. */
    fun workFileUrl(
        workId: String,
        name: String,
    ): String = fileUrl(FileFolder.Work, workId, name)

    /** What was on the board of a class. */
    fun boardPhotoUrl(
        sessionId: String,
        name: String,
    ): String = fileUrl(FileFolder.Board, sessionId, name)

    /** A photo or a paper a family sent back with an answer. */
    fun messageFileUrl(
        deliveryId: String,
        name: String,
    ): String = fileUrl(FileFolder.Message, deliveryId, name)

    private fun fileUrl(
        folder: FileFolder,
        id: String,
        name: String,
    ): String =
        api.baseUrl
            .newBuilder()
            .addPathSegment(SCHOOLS)
            .addPathSegment(folder.path)
            .addPathSegment(id)
            .addPathSegment(name)
            .build()
            .toString()

    val readings = ReadingStore(LiveReadingApi(api), cache)
    val practices = PracticeStore(LivePracticeApi(api, maps), cache)
    val todayChoices = TodayChoices(drafts)
    val codeSandbox = CodeSandbox(context, scope)

    /** No lesson at a school has a program our servers would run. */
    val codeRuns = CodeRuns { _, _, _, _ -> flowOf(CodeRunUpdate.Ended(MutationResult.Failed(ApiError.Unavailable))) }

    /** A lesson's recordings. Nothing a student writes is sent to be voiced. */
    private val voices = VoiceFiles(File(context.cacheDir, "voices"), api.http, images::isPrivate, sessions)
    val speech =
        SpeechPlayer(
            clips = { _, _, _, _ -> throw ApiException(ApiError.Unavailable) },
            files = voices,
            output = sound,
            sessions = sessions,
            scope = scope,
        )
    val sounds = Sounds(context, isTalking = { speech.playback.value?.state in listOf(SpeechState.Loading, SpeechState.Playing) })

    private val attendanceApi = LiveAttendanceApi(api)
    private val rollKind: RollKind =
        RollKind(attendanceApi) { input, saved ->
            attendance.settle(input, saved)
            scope.launch { keptDay.renew(isChanged = true) }
        }
    private val ownTestApi = LiveOwnTestApi(api, maps)
    private val testAnswerKind: TestAnswerKind = TestAnswerKind(ownTestApi) { workId, beat -> ownTests.hear(workId, beat) }

    private val roomKind = RoomKind(api)
    private val sheetKind: SheetKind = SheetKind(api, onSaved = { tests.settle() })

    private val kept: KeptThings = KeptThings(SealedKeptFiles(SealedFolder(context, "kept", KEPT_SEAL)))
    val waiting: WaitingChanges =
        WaitingChanges(
            kinds = listOf(rollKind, roomKind, sheetKind, testAnswerKind),
            kept,
            sessions,
            scope,
            onWaiting = { SendWaitingJob.follow(context, it) },
        )
    val ownTests: OwnTestStore = OwnTestStore(ownTestApi, cache, kept, waiting, testAnswerKind, ServerClock(SystemClock::elapsedRealtime))
    private val keptOwnDay = KeptOwnDay(kept, sessions, today, students.talk)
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

    init {
        scope.launch(Dispatchers.IO) { papers.forget() }
        scope.launch { waiting.load() }
        scope.launch { keptOwnDay.follow() }
        scope.launch { cache.followLanguage(context.shownLanguage()) }
        lessons.places.reconnect(drafts, networkAvailable(context))
        scope.launch {
            withContext(Dispatchers.IO) {
                draftFiles.forgetOld()
                openedFiles.forgetAll()
            }
            sessions.restore()
            launch {
                sessions.state.map { sessions.current }.distinctUntilChanged().collectLatest {
                    waiting.send()
                    keptOwnDay.restore()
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

    /** Whoever is on the screens has their own open. */
    private fun followDrafts() {
        scope.launch { drafts.follow { DraftsChange(next = sessions.current?.accountId) } }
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

        val DRAFTS_SEAL =
            SealedFile.Seal(
                masterKey = "android-keystore://zoonk_school_drafts_key",
                keyset = "drafts_keyset",
                preferences = "zoonk_school_drafts_keyset",
                associatedData = "zoonk-school-drafts",
            )
    }
}

/** Whoever left, logging out too, has two days to come back to what they wrote, as with everything a phone keeps. */
private fun File.forgetOld() =
    listFiles().orEmpty().filter { it.lastModified() < System.currentTimeMillis() - 2.days.inWholeMilliseconds }.forEach { it.delete() }
