package com.zoonk.android.feature.player

import androidx.compose.material3.SnackbarHostState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.test.junit4.ComposeContentTestRule
import androidx.compose.ui.test.junit4.StateRestorationTester
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.unit.LayoutDirection
import androidx.lifecycle.SavedStateHandle
import com.zoonk.android.app.AppContainer
import com.zoonk.android.app.LocalSnackbarHostState
import com.zoonk.android.data.ANA
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DraftStore
import com.zoonk.android.data.DraftsChange
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.SessionState
import com.zoonk.android.data.account
import com.zoonk.android.feature.activities.code.CodeSandbox
import com.zoonk.android.feature.activities.code.LocalCodeRuns
import com.zoonk.android.feature.activities.code.LocalCodeSandbox
import com.zoonk.android.feature.activities.code.ScriptedCodeRuns
import com.zoonk.android.feature.audio.FakeSpokenTakeApi
import com.zoonk.android.feature.audio.SpeechPlayer
import com.zoonk.android.feature.audio.SpokenTakes
import com.zoonk.android.feature.catalog.CatalogStore
import com.zoonk.android.feature.catalog.FakeCatalogApi
import com.zoonk.android.feature.goalcontent.ChapterKey
import com.zoonk.android.feature.goalcontent.GoalContentStore
import com.zoonk.android.feature.language.ReadingScriptStore
import com.zoonk.android.feature.maps.FixtureBaseMaps
import com.zoonk.android.feature.maps.LocalBaseMaps
import com.zoonk.android.feature.player.engine.LessonAction
import com.zoonk.android.feature.player.engine.LessonRun
import com.zoonk.android.feature.player.engine.bridge
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonLoad
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.PlayableLesson
import com.zoonk.android.feature.stages.learnerSummary
import com.zoonk.android.feature.tutor.FakeTutorApi
import com.zoonk.android.feature.tutor.TutorIdentity
import com.zoonk.android.feature.tutor.TutorSuggestion
import com.zoonk.android.feature.tutor.tutorStore
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.components.LocalPrivatePictures
import com.zoonk.android.ui.components.PrivatePictures
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.LessonPlace
import com.zoonk.api.models.ReadingScript
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import org.junit.rules.TemporaryFolder
import org.robolectric.RuntimeEnvironment
import org.robolectric.util.ReflectionHelpers
import java.io.File
import java.util.UUID

internal class LessonPlayerWindow(
    api: LessonPlayerApi,
    folder: TemporaryFolder,
) {
    val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    val store: LessonPlayerStore
    val viewModel: LessonPlayerViewModel

    init {
        val session = FakeSession(AuthenticatedSession(ANA, "token-a", "local-a"))
        val cache = AppCache(session, scope)
        val drafts = DraftStore(folder.newFolder(), scope, io = Dispatchers.Main.immediate)
        runBlocking { drafts.follow { DraftsChange(ANA) } }
        store = LessonPlayerStore(api, cache)
        viewModel =
            LessonPlayerViewModel(
                lessonId = LESSON_ID,
                studySessionId = null,
                firstAnswer = null,
                store = store,
                cache = cache,
                sessions = session,
                choices = TodayChoices(drafts),
                drafts = drafts,
                saved = SavedStateHandle(),
            )
    }
}

/** Plays a lesson in the real player against [FakeLessonPlayerApi], recording where it leads. */
internal class LessonPlayerHarness(
    private val rule: ComposeContentTestRule,
    private val newFolder: () -> File,
) {
    private val ana = AuthenticatedSession(ANA, "token-a", "local-a")
    val session = FakeSession(ana)
    var closed = 0
    val replaced = mutableListOf<AppRoute>()
    lateinit var api: FakeLessonPlayerApi
    val tutorApi = FakeTutorApi()
    val catalogApi = FakeCatalogApi()
    lateinit var catalog: CatalogStore
    val chapterApi = FakeChapterApi()
    lateinit var chapters: GoalContentStore
    lateinit var cache: AppCache
    val chapterKey = ChapterKey(UUID.fromString(GOAL_ID), UUID.fromString(CHAPTER_ID))
    lateinit var openAgain: () -> LessonPlayerViewModel

    /** What Android keeps for the screen when it closes the app in the background; a view model opened again reads it. */
    var saved = SavedStateHandle()
    lateinit var viewModel: LessonPlayerViewModel

    /** Where "I said it right" and its recording go. */
    val takesApi = FakeSpokenTakeApi()

    /** The code templates' sandbox; by default one whose page can't open. */
    var codeSandbox: (CoroutineScope) -> CodeSandbox = { CodeSandbox(openPage = { null }, scope = it) }

    val exits =
        object : LessonPlayerExits {
            override fun close() {
                closed++
            }

            override fun open(route: AppRoute) = Unit

            override fun replace(route: AppRoute) {
                replaced += route
            }
        }

    fun play(
        steps: List<LessonStep>,
        restoration: StateRestorationTester? = null,
        pictures: PrivatePictures? = null,
        layoutDirection: LayoutDirection? = null,
        withTutor: Boolean = false,
        speech: SpeechPlayer? = null,
        targetLanguage: String? = null,
        readingScript: ReadingScript? = null,
        heldAnswer: LessonAnswer? = null,
        place: LessonPlace? = null,
        configure: FakeLessonPlayerApi.() -> Unit = {},
    ) = play(
        playable(steps).copy(targetLanguage = targetLanguage, readingScript = readingScript, place = place),
        restoration,
        pictures,
        layoutDirection,
        withTutor,
        speech,
        heldAnswer,
        configure,
    )

    fun play(
        lesson: PlayableLesson,
        restoration: StateRestorationTester? = null,
        pictures: PrivatePictures? = null,
        layoutDirection: LayoutDirection? = null,
        withTutor: Boolean = false,
        speech: SpeechPlayer? = null,
        heldAnswer: LessonAnswer? = null,
        configure: FakeLessonPlayerApi.() -> Unit = {},
    ) {
        api = FakeLessonPlayerApi(LessonLoad.Ready(lesson)).apply(configure)
        val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
        cache = AppCache(session, scope)
        catalog = CatalogStore(catalogApi, cache)
        chapters = GoalContentStore(chapterApi, cache, timeZone = { "UTC" })
        val drafts = DraftStore(newFolder(), scope, io = Dispatchers.Main.immediate)
        runBlocking { drafts.follow { DraftsChange(ana.accountId) } }
        saved = SavedStateHandle()
        val store = LessonPlayerStore(api, cache)
        val newViewModel = {
            LessonPlayerViewModel(
                lessonId = LESSON_ID,
                studySessionId = null,
                firstAnswer = null,
                tapped = true,
                store = store,
                cache = cache,
                sessions = session,
                choices = TodayChoices(drafts),
                drafts = drafts,
                activeGoalId = { GOAL_ID },
                lessonStarted = catalog.lessonStarted[LESSON_ID],
                chapters = chapters,
                saved = saved,
                takes = SpokenTakes(takesApi, cache),
            )
        }
        viewModel = newViewModel()
        val sandbox = codeSandbox(scope)
        val codeRuns = ScriptedCodeRuns()
        openAgain = { newViewModel().also { it.open(lesson) } }

        val app =
            if (withTutor) {
                AppContainer.preview(RuntimeEnvironment.getApplication(), account = account(ANA)).also { app ->
                    rule.waitUntil(5000) { app.sessions.state.value is SessionState.SignedIn }
                    app.learnerSummary.summary.replace(learnerSummary())
                    ReflectionHelpers.setField(app, "tutor", tutorStore(tutorApi, app.cache, app.sessions))
                }
            } else {
                null
            }
        val content: @Composable () -> Unit = {
            ZoonkTheme {
                CompositionLocalProvider(
                    LocalSnackbarHostState provides SnackbarHostState(),
                    LocalCodeSandbox provides sandbox,
                    LocalCodeRuns provides codeRuns,
                    LocalPrivatePictures provides pictures,
                    LocalBaseMaps provides FixtureBaseMaps,
                    LocalLayoutDirection provides (layoutDirection ?: LocalLayoutDirection.current),
                    LocalLessonSpeech provides speech,
                ) {
                    val state by viewModel.state.collectAsState()
                    val ending by viewModel.ending.collectAsState()
                    LaunchedEffect(Unit) {
                        viewModel.open(lesson)
                        // Held before the first screen draws, as an answer the learner left on it.
                        if (heldAnswer != null) {
                            if (viewModel.state.value?.bridge == true) viewModel.dispatch(LessonAction.Continue)
                            viewModel.select(heldAnswer)
                        }
                    }
                    val navigator = rememberAppNavigator()
                    LessonPlayer(
                        lesson,
                        state,
                        ending,
                        viewModel,
                        exits,
                        navigator,
                        tutor =
                            app?.let {
                                lessonTutor(
                                    it,
                                    navigator,
                                    TutorIdentity("Sam", BuddyLook()),
                                    LESSON_SUGGESTIONS,
                                    canAsk = true,
                                    asksWhy = false,
                                )
                            } ?: testTutor,
                    )
                }
            }
        }
        if (restoration != null) restoration.setContent(content) else rule.setContent(content)
        rule.waitUntil {
            api.startGate?.let { api.startRunIds.isNotEmpty() } ?: viewModel.state.value
                ?.run
                .let { it is LessonRun.Started || it is LessonRun.Refused }
        }
    }

    fun tap(text: String) = rule.onNodeWithText(text).performClick()
}

private const val GOAL_ID = "00000000-0000-4000-8000-000000000011"

private val LESSON_SUGGESTIONS =
    listOf(
        TutorSuggestion("Explain it more simply", "simpler"),
        TutorSuggestion("Explain in more detail", "deeper"),
        TutorSuggestion("Give me another example", "example"),
    )

/** The player with [lesson] open, for a test that reads its state rather than its screens. */
@OptIn(ExperimentalCoroutinesApi::class)
internal suspend fun TestScope.openPlayer(
    api: FakeLessonPlayerApi,
    lesson: PlayableLesson,
    session: FakeSession,
    folder: TemporaryFolder,
    cache: AppCache = AppCache(session, backgroundScope),
    readingScripts: ReadingScriptStore? = null,
): LessonPlayerViewModel {
    val drafts = DraftStore(folder.newFolder(), backgroundScope, StandardTestDispatcher(testScheduler))
    drafts.follow { DraftsChange("ana") }
    return LessonPlayerViewModel(
        lessonId = LESSON_ID,
        studySessionId = null,
        firstAnswer = null,
        tapped = true,
        store = LessonPlayerStore(api, cache),
        cache = cache,
        sessions = session,
        choices = TodayChoices(drafts),
        drafts = drafts,
        saved = SavedStateHandle(),
        readingScripts = readingScripts,
    ).also { it.open(lesson) }
}
