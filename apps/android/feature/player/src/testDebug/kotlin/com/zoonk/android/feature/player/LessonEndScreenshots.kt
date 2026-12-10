package com.zoonk.android.feature.player

import android.graphics.Bitmap
import androidx.activity.ComponentActivity
import androidx.compose.material3.SnackbarHostState
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.lifecycle.SavedStateHandle
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.window.testing.layout.WindowLayoutInfoPublisherRule
import com.zoonk.android.R
import com.zoonk.android.app.LocalSnackbarHostState
import com.zoonk.android.data.ANA
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DraftStore
import com.zoonk.android.data.FakeSession
import com.zoonk.android.feature.player.engine.HyperdriveStart
import com.zoonk.android.feature.player.engine.LessonAction
import com.zoonk.android.feature.player.engine.LessonPlayerState
import com.zoonk.android.feature.player.engine.reduce
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.model.LessonLoad
import com.zoonk.android.feature.player.model.toStepResult
import com.zoonk.android.feature.savedlessons.LessonBookmark
import com.zoonk.android.feature.session.fixture
import com.zoonk.android.feature.story.storyBeats
import com.zoonk.android.feature.tutor.TutorIdentity
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.scaffold.unfoldBook
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.tapForRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.ApiJson
import com.zoonk.api.models.LessonFit
import com.zoonk.api.models.LibraryLessonCompletion
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.util.UUID
import kotlin.time.Instant

/**
 * Review screenshots of a lesson's end, signed in, in a session and as a guest, written only on demand:
 * `./gradlew :feature:player:testDebugUnitTest --tests '*LessonEndScreenshots*' --rerun -Pzoonk.shots=<folder>`.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class LessonEndScreenshots {
    @get:Rule(order = 0)
    val folds = WindowLayoutInfoPublisherRule()

    @get:Rule(order = 1)
    val compose = createAndroidComposeRule<ComponentActivity>()

    @get:Rule(order = 2)
    val temporary = TemporaryFolder()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    @Config(qualifiers = BOOK)
    fun bookSignedIn() = capture("lessonend-signed-in-book", SIGNED_IN, LessonEnding(nextLessonId = NEXT_LESSON), fold = true)

    @Test
    @Config(qualifiers = BOOK)
    fun bookInSession() = capture("lessonend-session-book", IN_SESSION, IN_SESSION_END, fold = true)

    @Test
    @Config(qualifiers = BOOK)
    fun bookGuest() = capture("lessonend-guest-book", SIGNED_IN, LessonEnding(guest = true, fit = FIT), fold = true)

    @Test
    @Config(qualifiers = BOOK, fontScale = 2f)
    fun bookSignedInAtTwiceTheFontSize() =
        capture("lessonend-signed-in-book-font200", SIGNED_IN, LessonEnding(nextLessonId = NEXT_LESSON), fold = true)

    @Test
    @Config(qualifiers = PHONE)
    fun phoneSignedIn() = capture("lessonend-signed-in-phone", SIGNED_IN, LessonEnding(nextLessonId = NEXT_LESSON))

    @Test
    @Config(qualifiers = "pt-rBR-w411dp-h891dp-night-xxhdpi", fontScale = 2f)
    fun phoneInSessionWithLargeTextInDark() =
        capture("lessonend-session-phone-pt-dark-contrast-font200", IN_SESSION, IN_SESSION_END, moreContrast = true)

    @Test
    @Config(qualifiers = PHONE)
    fun phoneGuest() = capture("lessonend-guest-phone", SIGNED_IN, LessonEnding(guest = true, fit = FIT))

    @Test
    @Config(qualifiers = PHONE)
    fun phoneSignedInActions() =
        capture("lessonend-signed-in-actions-phone", SIGNED_IN, LessonEnding(nextLessonId = NEXT_LESSON), showActions = true)

    @Test
    @Config(qualifiers = PHONE)
    fun phoneGuestActions() = capture("lessonend-guest-actions-phone", SIGNED_IN, LessonEnding(guest = true, fit = FIT), showActions = true)

    @Test
    @Config(qualifiers = TABLET)
    fun tabletSignedIn() = capture("lessonend-signed-in-tablet", SIGNED_IN, LessonEnding(nextLessonId = NEXT_LESSON))

    @Test
    @Config(qualifiers = TABLET)
    fun tabletGuest() = capture("lessonend-guest-tablet", SIGNED_IN, LessonEnding(guest = true, fit = FIT))

    @Test
    @Config(qualifiers = PHONE)
    fun phonePlanReveal() = capture("lessonend-plan-reveal-phone", PLAN_REVEAL, LessonEnding())

    @Test
    @Config(qualifiers = TABLET)
    fun tabletPlanReveal() = capture("lessonend-plan-reveal-tablet", PLAN_REVEAL, LessonEnding())

    @Test
    @Config(qualifiers = "w390dp-h850dp-xxhdpi")
    fun dismissLevelOfferPhone() = captureDismissedOffer("level-check-dismissed-phone")

    @Test
    @Config(qualifiers = "w800dp-h920dp-night-xhdpi", fontScale = 2f)
    fun dismissLevelOfferExpanded() = captureDismissedOffer("level-check-dismissed-expanded-dark-font200")

    private fun captureDismissedOffer(name: String) {
        val player = LessonPlayerHarness(compose) { temporary.newFolder() }
        player.play(steps) { completion = LEVEL_CHECK }
        (listOf(RIGHT_OPTION, appString(R.string.player_action_check)) + List(5) { appString(R.string.player_action_continue) }).forEach {
            compose.onNodeWithText(it).tapForRender()
        }
        write("$name-before", compose.onRoot().captureRender().asAndroidBitmap())
        compose.onNodeWithText(appString(R.string.placementtest_not_now)).tapForRender()
        write(name, compose.onRoot().captureRender().asAndroidBitmap())
    }

    @Test
    @Config(qualifiers = "w390dp-h850dp-xxhdpi")
    fun finalSessionLessonKeepsItsOffer() = captureFinalOffer("final-session-level-check-phone")

    @Test
    @Config(qualifiers = "w800dp-h920dp-night-xhdpi", fontScale = 2f)
    fun finalSessionLessonKeepsItsOfferAtLargeText() = captureFinalOffer("final-session-level-check-expanded-dark-font200")

    @Test
    @Config(qualifiers = PHONE)
    fun earnedTestOutAfterTheLastLesson() =
        capture(
            "test-out-last-lesson",
            IN_SESSION.withTestOut(),
            IN_SESSION_END,
            checkTestOut = true,
        )

    private fun captureFinalOffer(name: String) {
        val sessionId = UUID.fromString("2b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5c")
        val player = LessonPlayerHarness(compose) { temporary.newFolder() }
        player.play(steps) {
            runSessionId = sessionId
            completion =
                IN_SESSION.replaceFirst(
                    """"studyBlock":""",
                    """"placementOffer":{"kind":"quick","goalId":"${player.chapterKey.goalId}"},"studyBlock":""",
                )
        }
        (
            listOf(RIGHT_OPTION, appString(R.string.player_action_check)) +
                List(6) {
                    appString(R.string.player_action_continue)
                }
        ).forEach { compose.onNodeWithText(it).tapForRender() }

        compose.onNodeWithText(appString(R.string.tutor_offer_take_test)).assertIsDisplayed()
        write(name, compose.onRoot().captureRender().asAndroidBitmap())
        compose.onNodeWithText(appString(R.string.placementtest_not_now)).tapForRender()
        assertEquals(listOf(RUN_ID), player.api.dismissedOffers)
        compose.onNodeWithText(appString(R.string.tutor_offer_take_test)).assertDoesNotExist()
        write("$name-dismissed", compose.onRoot().captureRender().asAndroidBitmap())
        compose.onNodeWithText(appString(R.string.player_action_continue)).tapForRender()
        compose.runOnIdle { assertEquals(listOf(AppRoute.Today), player.replaced) }
    }

    @Test
    @Config(qualifiers = PHONE)
    fun levelOfferPhone() = capture("level-check-offer-phone", LEVEL_CHECK, LessonEnding())

    @Test
    @Config(qualifiers = "w411dp-h891dp-night-xxhdpi")
    fun levelOfferPhoneDark() = capture("level-check-offer-phone-dark", LEVEL_CHECK, LessonEnding())

    @Test
    @Config(qualifiers = TABLET)
    fun levelOfferTablet() = capture("level-check-offer-tablet", LEVEL_CHECK, LessonEnding())

    @Test
    @Config(qualifiers = "w1280dp-h800dp-land-night-xhdpi")
    fun levelOfferTabletDark() = capture("level-check-offer-tablet-dark", LEVEL_CHECK, LessonEnding())

    private val steps = listOf(checkStep("quiz"), summaryStep("end"))

    @Test
    @Config(qualifiers = PHONE)
    fun levelAndEnergy() = captureCoreStory("level-and-energy", "level", "energy")

    @Test
    @Config(qualifiers = PHONE)
    fun mission() = captureCoreStory("all-missions", "mission")

    @Test
    @Config(qualifiers = PHONE)
    fun milestone() = captureCoreStory("belt-milestone", "milestone")

    @Test
    @Config(qualifiers = PHONE)
    fun certificate() = captureCoreStory("certificate", "certificate")

    @Test
    @Config(qualifiers = PHONE)
    fun chapterFinished() = captureCoreStory("chapter-end", "chapter-finished")

    private fun captureCoreStory(
        fixture: String,
        vararg screens: String,
    ) {
        val fixtures = ApiJson.parseToJsonElement(File("../../../../packages/core/fixtures/completion-stories.json").readText()).jsonObject
        val result = ApiJson.parseToJsonElement(IN_SESSION).jsonObject
        val completion = JsonObject(result + ("studyBlock" to fixtures.getValue(fixture)))
        capture("story-$fixture", completion.toString(), IN_SESSION_END, following = screens.toList())
    }

    private fun completed(json: String): LessonPlayerState {
        val started =
            reduce(
                LessonPlayerState.initial(LESSON_ID, steps, now = 0),
                LessonAction.RunStarted(RUN_ID, emptyList(), HyperdriveStart(emptySet(), 0), Instant.parse("2026-10-28T10:00:00Z")),
                0,
            )
        return listOf(
            LessonAction.SelectAnswer("quiz", LessonAnswer.Check("right")),
            LessonAction.CheckResolved("quiz", checkResult(true).toStepResult(RIGHT_OPTION), counts = true),
            LessonAction.Continue,
            LessonAction.Continue,
            LessonAction.CompletionSaved(ApiJson.decodeFromString(LibraryLessonCompletion.serializer(), json)),
        ).fold(started) { state, action -> reduce(state, action, 0) }
    }

    private fun capture(
        name: String,
        json: String,
        ending: LessonEnding,
        fold: Boolean = false,
        moreContrast: Boolean = false,
        checkTestOut: Boolean = false,
        following: List<String> = emptyList(),
        showActions: Boolean = false,
    ) {
        val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
        val session = FakeSession(AuthenticatedSession(ANA, "token", "local"))
        val cache = AppCache(session, scope)
        val drafts = DraftStore(temporary.newFolder(), scope)
        val viewModel =
            LessonPlayerViewModel(
                LESSON_ID,
                null,
                null,
                LessonPlayerStore(FakeLessonPlayerApi(LessonLoad.Ready(playable(steps))), cache),
                cache,
                session,
                TodayChoices(drafts),
                drafts,
                saved = SavedStateHandle(),
            )
        val opened = mutableListOf<AppRoute>()
        val exits =
            object : LessonPlayerExits {
                override fun close() = Unit

                override fun open(route: AppRoute) {
                    opened += route
                }

                override fun replace(route: AppRoute) = Unit
            }

        compose.setContent {
            ZoonkTheme(moreContrast = moreContrast) {
                CompositionLocalProvider(LocalSnackbarHostState provides SnackbarHostState()) {
                    LessonPlayer(
                        playable(steps),
                        completed(json),
                        ending,
                        viewModel,
                        exits,
                        rememberAppNavigator(),
                        tutor = LessonTutor(TutorIdentity("Sam", look = null)) { _, _, _, _, _, _ -> },
                        bookmark = { LessonBookmark(saved = true) {} },
                    )
                }
            }
        }
        if (fold) compose.unfoldBook(folds) else compose.waitForIdle()
        compose.mainClock.advanceTimeBy(10_000)
        compose.waitForIdle()
        if (checkTestOut || showActions || json == LEVEL_CHECK || json == PLAN_REVEAL) {
            val beats = ApiJson.decodeFromString(LibraryLessonCompletion.serializer(), json).storyBeats(LESSON_ID, 2, 3)
            repeat(if (checkTestOut || (showActions && !ending.guest)) beats.lastIndex else beats.size) {
                compose.onNodeWithText(appString(R.string.player_action_continue)).tapForRender()
            }
        }
        write(name, compose.onRoot().captureRender().asAndroidBitmap())
        for (screen in following) {
            compose.onNodeWithText(appString(R.string.player_action_continue)).tapForRender()
            write("story-beat-$screen-phone", compose.onRoot().captureRender().asAndroidBitmap())
        }
        if (checkTestOut) {
            compose.onNodeWithText(appString(R.string.session_test_out_this_chapter)).assertIsDisplayed()
            compose.onNodeWithText(appString(R.string.tutor_offer_take_test)).tapForRender()
            compose.runOnIdle { assertEquals(listOf(AppRoute.TestOut(chapterId = TEST_OUT_CHAPTER)), opened) }
        }
    }

    private fun write(
        name: String,
        bitmap: Bitmap,
    ) {
        val file = File(folder, "$name.png").apply { parentFile?.mkdirs() }
        writeRender(file, bitmap)
        println("Screenshot ${file.path}")
    }
}

private const val BOOK = "w852dp-h883dp-xhdpi"
private const val PHONE = "w411dp-h891dp-xxhdpi"
private const val TABLET = "w1280dp-h800dp-land-xhdpi"
private const val NEXT_LESSON = "00000000-0000-4000-8000-000000000099"
private const val TEST_OUT_CHAPTER = "00000000-0000-4000-8000-000000000098"

private fun String.withTestOut(): String =
    replace(
        """"testOutOffer":null""",
        """"testOutOffer":{"chapterId":"$TEST_OUT_CHAPTER","chapterTitle":"Cells","goalId":"00000000-0000-4000-8000-000000000031","lessonsLeft":4}""",
    )

private val SIGNED_IN =
    COMPLETION
        .replace(
            """"reached":{"energy":null,"level":null}""",
            """"reached":{"energy":80,"level":{"brainPower":3501,"color":"yellow","level":3}}""",
        ).replace(""""totalBrainPower":130""", """"totalBrainPower":3501""")

private val LEVEL_CHECK =
    SIGNED_IN.replace(
        """"studyBlock":null""",
        """"studyBlock":null,"placementOffer":{"kind":"quick","goalId":"00000000-0000-4000-8000-000000000031"}""",
    )

private val PLAN_REVEAL =
    SIGNED_IN.replace(
        "\"studyBlock\":null",
        "\"studyBlock\":null,\"planReveal\":{\"goalId\":\"00000000-0000-4000-8000-000000000031\",\"goalTitle\":\"Learn bird songs\",\"planReady\":true}",
    )

private val IN_SESSION =
    SIGNED_IN.replace(
        """"studyBlock":null""",
        """
        "studyBlock":{"blockId":"2b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5b","brainPower":50,"capsulesOpened":0,"ceremony":null,"certificates":[],
         "checkpoint":null,"completedMissions":["somethingNew"],"correct":2,"finishedChapter":null,"goalId":null,"held":null,"milestones":[],
         "missions":[{"done":1,"kind":"somethingNew","status":"done","total":1},{"done":0,"kind":"review","status":"todo","total":1}],
         "netScore":null,"reached":{"energy":80,"level":{"brainPower":3501,"color":"yellow","level":3}},
         "sessionId":"2b4c3e1a-1c2d-4e5f-8a9b-0c1d2e3f4a5c","testOutOffer":null,"topHyperdrive":0,"total":3}
        """.trimIndent(),
    )

private val IN_SESSION_END = LessonEnding(inSession = true)

private val FIT: LessonFit =
    ApiJson.decodeFromString(
        LessonFit.serializer(),
        """
        {"chapter":{"id":"00000000-0000-4000-8000-000000000031","lessonCount":6,"lessonNumber":2,"title":"How clouds form"},
         "course":{"chapterCount":8,"id":"00000000-0000-4000-8000-000000000032","minutes":240,"startChapterId":null,"title":"Weather, from the ground up"}}
        """.trimIndent(),
    )
