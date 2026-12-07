package com.zoonk.android.feature.challenge

import android.graphics.Bitmap
import androidx.activity.ComponentActivity
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.unit.LayoutDirection
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.window.testing.layout.WindowLayoutInfoPublisherRule
import com.zoonk.android.data.ANA
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.GenerationEvent
import com.zoonk.android.data.GenerationSource
import com.zoonk.android.feature.exam.FakeMockApi
import com.zoonk.android.feature.exam.writingPaperApi
import com.zoonk.android.feature.mock.MockStore
import com.zoonk.android.feature.session.decodeFixture
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.components.LocalClock
import com.zoonk.android.ui.scaffold.unfoldBook
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.Challenge
import com.zoonk.api.models.ChallengeGeneration
import com.zoonk.api.models.ChallengeMove
import com.zoonk.api.models.ChallengeMoveUndo
import com.zoonk.api.models.ChallengeStart
import com.zoonk.api.models.Generation
import com.zoonk.api.models.StudyBlockStart
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.emptyFlow
import kotlinx.datetime.LocalDate
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.time.Clock
import java.time.Instant
import java.time.ZoneId
import java.util.UUID

/**
 * Review screenshots of the challenge intro, written only on demand:
 * `./gradlew :feature:practice:testDebugUnitTest --tests '*ChallengeScreenshots*' --rerun -Pzoonk.shots=<folder>`.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class ChallengeScreenshots {
    @get:Rule(order = 0)
    val folds = WindowLayoutInfoPublisherRule()

    @get:Rule(order = 1)
    val rule = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    private val clock = Clock.fixed(Instant.now(), ZoneId.systemDefault())

    private fun show(
        name: String,
        vararg fields: Pair<String, Any?>,
        moved: Boolean = false,
        writing: Boolean = false,
        fold: Boolean = false,
        dark: Boolean = false,
        rightToLeft: Boolean = false,
        refused: Boolean = false,
        mocks: FakeMockApi = FakeMockApi(null),
    ) {
        val challenge: Challenge = decodeFixture("challenge", *fields)
        val api =
            object : ChallengeApi {
                override suspend fun challenge(
                    session: AuthenticatedSession,
                    planItemId: UUID,
                    timeZone: String,
                ) = challenge

                override suspend fun start(
                    session: AuthenticatedSession,
                    planItemId: UUID,
                    input: StudyBlockStart,
                ): ChallengeStart =
                    if (refused) throw ApiException(ApiError.Unavailable, "QUESTIONS_NEEDED", status = 409) else error("Not used")

                // The questions it needs would go past the month's cap, so the start is refused with the day more come back.
                override suspend fun writeQuestions(
                    session: AuthenticatedSession,
                    planItemId: UUID,
                ): ChallengeGeneration =
                    if (refused) {
                        throw ApiException(
                            ApiError.Unavailable,
                            "USAGE_LIMIT_REACHED",
                            402,
                            com.zoonk.api.ApiJson.parseToJsonElement(
                                """{"limit":{"availableAt":"${java.time.Instant.now().plus(
                                    java.time.Duration.ofDays(9),
                                )}","period":"rolling30Days","resource":"mockExam","tier":"free"}}""",
                            ),
                        )
                    } else {
                        error("Not used")
                    }

                override suspend fun move(
                    session: AuthenticatedSession,
                    planItemId: UUID,
                    timeZone: String,
                ) = ChallengeMove(UUID.randomUUID(), LocalDate(2026, 11, 2), leftOutEffect, null)

                override suspend fun undoMove(
                    session: AuthenticatedSession,
                    planItemId: UUID,
                    changeId: UUID,
                    timeZone: String,
                ) = ChallengeMoveUndo(planItemId)
            }
        val source =
            object : GenerationSource {
                override fun events(id: String) = emptyFlow<GenerationEvent>()

                override suspend fun status(id: String) = Generation.Status.RUNNING
            }
        val cache =
            AppCache(
                FakeSession(AuthenticatedSession(ANA, "token", "local")),
                CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate),
            )
        val viewModel =
            ChallengeViewModel(
                challenge.planItemId,
                null,
                ChallengeStore(api, cache) { "UTC" },
                source,
                SavedStateHandle(),
                MockStore(mocks, cache),
            )
        if (moved) viewModel.moveToMonday()

        rule.setContent {
            ZoonkTheme(darkTheme = dark, moreContrast = dark) {
                CompositionLocalProvider(
                    LocalClock provides clock,
                    LocalLayoutDirection provides if (rightToLeft) LayoutDirection.Rtl else LayoutDirection.Ltr,
                ) {
                    val ui by viewModel.ui.collectAsStateWithLifecycle()
                    val navigator = rememberAppNavigator()
                    when {
                        ui.moved != null -> ChallengeMoved(ui, viewModel, navigator)
                        writing -> ChallengeView(challenge, ui.copy(writing = true), viewModel, navigator, null) {}
                        else -> ChallengeView(challenge, ui, viewModel, navigator, null) {}
                    }
                }
            }
        }
        if (fold) rule.unfoldBook(folds)
        if (refused) viewModel.start()
        rule.waitForIdle()
        val bitmap = rule.onRoot().captureRender().asAndroidBitmap()
        writeRender(File(folder, "$name.png"), bitmap)
    }

    private val leftOutEffect =
        com.zoonk.api.ApiJson.decodeFromString(
            com.zoonk.api.models.PlanEffect
                .serializer(),
            """{"endDateAfter":"2026-12-04","endDateBefore":"2026-12-04","lessonsAdded":0,"lessonsRemoved":2,"lessonsLeftOut":["Cell respiration","Photosynthesis"]}""",
        )

    private val sections =
        JsonArray(
            listOf(
                JsonObject(
                    mapOf(
                        "index" to JsonPrimitive(0),
                        "minutes" to JsonPrimitive(150),
                        "name" to JsonPrimitive("Linguagens"),
                        "questions" to JsonPrimitive(45),
                        "tools" to JsonNull,
                    ),
                ),
                JsonObject(
                    mapOf(
                        "index" to JsonPrimitive(1),
                        "minutes" to JsonPrimitive(150),
                        "name" to JsonPrimitive("Humanas"),
                        "questions" to JsonPrimitive(45),
                        "tools" to JsonNull,
                    ),
                ),
            ),
        )

    private val call =
        com.zoonk.api.ApiJson.parseToJsonElement(
            """{"goals":[{"description":"Ask if the flat is still free","label":"Is it available?"},""" +
                """{"description":"Set a time to see the flat","label":"Book a viewing"}],""" +
                """"level":"A2","minutes":2,"targetLanguage":"en","title":"Call to book a viewing"}""",
        )

    private val weeklyCall =
        arrayOf<Pair<String, Any?>>(
            "kind" to "weekly",
            "passMark" to null,
            "questions" to 0,
            "topics" to JsonArray(emptyList()),
            "call" to call,
        )

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneTrickster() = show("phone-trickster")

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun tabletTrickster() = show("tablet-trickster")

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneWeekly() = show("phone-weekly", "kind" to "weekly", "startTime" to "09:00", "canMove" to true, "passMark" to null)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneWeeklyCall() = show("phone-weekly-call", *weeklyCall)

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun tabletWeeklyCall() = show("tablet-weekly-call", *weeklyCall)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneWeeklyCallDone() =
        show(
            "phone-weekly-call-done",
            *weeklyCall,
            "status" to "done",
            "blockId" to "0f7c2b4e-5a51-4c55-9a43-6d2a3f1b9e10",
            "result" to
                com.zoonk.api.ApiJson
                    .parseToJsonElement("""{"correct":2,"passed":true,"total":3}"""),
        )

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phonePhaseCallRematch() = show("phone-phase-call-rematch", "questions" to 0, "rematch" to true, "call" to call)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneTricksterRematch() = show("phone-trickster-rematch", "rematch" to true)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneMock() = show("phone-mock", *mock)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneMockToday() = show("phone-mock-today", *mock, "date" to "2026-10-29", "status" to "ready")

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneMockPreparing() = show("phone-mock-preparing", *mockToday, mocks = writingPaperApi(null, clock.millis()))

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun tabletMockPreparing() = show("tablet-mock-preparing", *mockToday, mocks = writingPaperApi(null, clock.millis()))

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun phoneMockPreparingDark() =
        show("phone-mock-preparing-dark-more-contrast", *mockToday, mocks = writingPaperApi(null, clock.millis()), dark = true)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phonePlusRequired() = show("phone-plus", "status" to "plusRequired")

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneStartRefused() = show("phone-start-refused", *mock, refused = true)

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun tabletStartRefused() = show("tablet-start-refused", *mock, refused = true)

    @Test
    @Config(qualifiers = "w411dp-h1400dp-xxhdpi")
    fun phoneStartRefusedAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        show("phone-start-refused-font200", *mock, refused = true)
    }

    @Test
    @Config(qualifiers = "w891dp-h411dp-land-xxhdpi")
    fun landscapePlusRequiredLargeFont() {
        RuntimeEnvironment.setFontScale(2f)
        show("landscape-plus-font200", "status" to "plusRequired", "mock" to true, "topics" to JsonArray(emptyList()))
    }

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneTried() =
        show(
            "phone-tried",
            "status" to "tried",
            "reinforcementLessons" to 2,
            "blockId" to "7b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b",
        )

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneUpcoming() = show("phone-upcoming", "status" to "upcoming", "date" to "2026-11-04")

    /** A phase duel whose lessons before it aren't done: no day yet, so its line is locked. */
    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneUpcomingAfterLessons() = show("phone-upcoming-after-lessons", "status" to "upcoming", "date" to null)

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun phoneUpcomingAfterLessonsDark() =
        show("phone-upcoming-after-lessons-dark-more-contrast", "status" to "upcoming", "date" to null, dark = true)

    /** Today's duel, waiting on today's lessons. */
    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneWaitsOnLessons() = show("phone-waits-on-lessons", "status" to "ready", "waitReason" to "lessons")

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneMoved() = show("phone-moved", "kind" to "weekly", "canMove" to true, moved = true)

    private val noTopics = "topics" to JsonArray(emptyList())

    private val mock =
        arrayOf(
            "mock" to true,
            "number" to 3,
            "examName" to "ENEM",
            "minutes" to 300,
            "questions" to 90,
            "netScored" to false,
            "sections" to sections,
            "topics" to JsonArray(emptyList()),
            "passMark" to null,
            "date" to "2026-11-01",
            "startTime" to "13:30",
            "status" to "upcoming",
            "canMove" to true,
        )

    /** Today's mock, still being prepared. */
    private val mockToday = mock + arrayOf("access" to "preparing", "date" to "2026-10-29", "status" to "ready")

    @Test
    @Config(qualifiers = BOOK)
    fun bookTrickster() = show("book-trickster", fold = true)

    @Test
    @Config(qualifiers = SMALL_BOOK)
    fun smallBookTrickster() = show("small-book-trickster", fold = true)

    @Test
    @Config(qualifiers = BOOK, fontScale = 2f)
    fun bookTricksterLargeFont() = show("book-trickster-font200", fold = true)

    @Test
    @Config(qualifiers = BOOK)
    fun bookTricksterWithoutTopics() = show("book-trickster-no-topics", noTopics, fold = true)

    @Test
    @Config(qualifiers = SMALL_BOOK)
    fun smallBookTricksterWithoutTopics() = show("small-book-trickster-no-topics", noTopics, fold = true)

    @Test
    @Config(qualifiers = BOOK)
    fun bookTricksterWithoutTopicsRightToLeft() = show("book-trickster-no-topics-rtl", noTopics, fold = true, rightToLeft = true)

    @Test
    @Config(qualifiers = BOOK)
    fun bookTricksterWithoutTopicsDark() = show("book-trickster-no-topics-dark-more-contrast", noTopics, fold = true, dark = true)

    @Test
    @Config(qualifiers = BOOK, fontScale = 2f)
    fun bookTricksterWithoutTopicsLargeFont() = show("book-trickster-no-topics-font200", noTopics, fold = true)

    @Test
    @Config(qualifiers = MEDIUM)
    fun mediumTricksterWithoutTopics() = show("medium-trickster-no-topics", noTopics)

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun tabletTricksterWithoutTopics() = show("tablet-trickster-no-topics", noTopics)

    @Test
    @Config(qualifiers = BOOK)
    fun bookTriedWithoutTopics() =
        show("book-tried-no-topics", noTopics, "status" to "tried", "blockId" to "7b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b", fold = true)

    @Test
    @Config(qualifiers = BOOK)
    fun bookMock() = show("book-mock", *mock, fold = true)

    @Test
    @Config(qualifiers = SMALL_BOOK)
    fun smallBookMock() = show("small-book-mock", *mock, fold = true)

    @Test
    @Config(qualifiers = BOOK)
    fun bookMovedRightToLeft() =
        show("book-moved-rtl", "kind" to "weekly", "canMove" to true, moved = true, fold = true, rightToLeft = true)

    @Test
    @Config(qualifiers = BOOK)
    fun bookWriting() = show("book-writing", writing = true, fold = true)

    @Test
    @Config(qualifiers = SMALL_BOOK)
    fun smallBookWriting() = show("small-book-writing", writing = true, fold = true)

    @Test
    @Config(qualifiers = BOOK)
    fun bookWritingRightToLeft() = show("book-writing-rtl", writing = true, fold = true, rightToLeft = true)

    @Test
    @Config(qualifiers = BOOK)
    fun bookWritingDark() = show("book-writing-dark-more-contrast", writing = true, fold = true, dark = true)

    @Test
    @Config(qualifiers = BOOK, fontScale = 2f)
    fun bookWritingLargeFont() = show("book-writing-font200", writing = true, fold = true)

    @Test
    @Config(qualifiers = "w411dp-h891dp-xxhdpi")
    fun phoneWriting() = show("phone-writing", writing = true)

    @Test
    @Config(qualifiers = MEDIUM)
    fun mediumWriting() = show("medium-writing", writing = true)

    @Test
    @Config(qualifiers = BOOK)
    fun bookMoved() = show("book-moved", "kind" to "weekly", "canMove" to true, moved = true, fold = true)

    @Test
    @Config(qualifiers = SMALL_BOOK)
    fun smallBookMoved() = show("small-book-moved", "kind" to "weekly", "canMove" to true, moved = true, fold = true)

    @Test
    @Config(qualifiers = BOOK, fontScale = 2f)
    fun bookMovedLargeFont() = show("book-moved-font200", "kind" to "weekly", "canMove" to true, moved = true, fold = true)

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-xhdpi")
    fun tabletMoved() = show("tablet-moved", "kind" to "weekly", "canMove" to true, moved = true)
}

private const val BOOK = "w852dp-h883dp-xhdpi"
private const val SMALL_BOOK = "w707dp-h823dp-xhdpi"
private const val MEDIUM = "w700dp-h840dp-xhdpi"
