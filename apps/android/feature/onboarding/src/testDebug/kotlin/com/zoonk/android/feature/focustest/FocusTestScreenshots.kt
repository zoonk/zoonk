package com.zoonk.android.feature.focustest

import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.isRoot
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onLast
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.GenerationRun
import com.zoonk.android.data.SignInResult
import com.zoonk.android.feature.onboarding.FakeOnboardingApi
import com.zoonk.android.feature.onboarding.GOAL_ID
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.onboarding.completionOf
import com.zoonk.android.feature.onboarding.focusCheckpointOf
import com.zoonk.android.feature.onboarding.focusOf
import com.zoonk.android.feature.onboarding.focusOfferOf
import com.zoonk.android.feature.onboarding.focusSittingOf
import com.zoonk.android.feature.onboarding.focusTestOf
import com.zoonk.android.feature.onboarding.placementOf
import com.zoonk.android.feature.placementtest.Sitting
import com.zoonk.android.feature.plan.FakePlanApi
import com.zoonk.android.feature.plan.PlanStore
import com.zoonk.android.feature.questions.NotToday
import com.zoonk.android.feature.questions.PlacementNote
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.captureRender
import com.zoonk.android.ui.testing.tapForRender
import com.zoonk.android.ui.testing.writeRender
import com.zoonk.android.ui.theme.ZoonkTheme
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.ParameterizedRobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.io.IOException

/**
 * Review screenshots of an exam's Focus test with many subjects, in light and dark, written only on demand:
 * `./gradlew :feature:onboarding:testDebugUnitTest --tests '*FocusTestScreenshots*' --rerun -Pzoonk.shots=<folder>`.
 */
@RunWith(ParameterizedRobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w411dp-h891dp-xxhdpi")
class FocusTestScreenshots(
    private val theme: String,
) {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val folder = System.getProperty("zoonk.shots").orEmpty()

    @Before
    fun onlyOnDemand() = assumeTrue("Pass -Pzoonk.shots=<folder> to write them", folder.isNotEmpty())

    @Test
    fun offer() = shoot("offer", FakeOnboardingApi().apply { placement = NOT_STARTED })

    /** An exam whose answers only set where each subject starts: no date, or one subject. */
    @Test
    fun offerStart() =
        shoot(
            "offer-start",
            FakeOnboardingApi().apply {
                placement =
                    placementOf(next = null, focusTest = focusTestOf(suggestsFocus = false))
            },
        )

    @Test
    fun question() = shoot("question", startable(focusSittingOf(answered = 3))) { tap(appString(R.string.placementtest_start)) }

    @Test
    fun questionManyUnknown() =
        shoot("question-many-unknown", startable(focusSittingOf(answered = 5, hint = "manyUnknown"))) {
            tap(appString(R.string.placementtest_start))
        }

    @Test
    fun resume() = shoot("question-resumed", FakeOnboardingApi().apply { placement = RESUMING })

    @Test
    fun ended() =
        shoot(
            "ended",
            FakeOnboardingApi().apply {
                placement =
                    placementOf(
                        status = "done",
                        next = null,
                        answered = 15,
                        focusTest = answered(focusSittingOf(answered = 15, subject = null)),
                    )
            },
        )

    @Test
    fun waiting() = shoot("waiting", FakeOnboardingApi().apply { placement = placementOf(status = "waitingForQuestions", next = null) })

    /** The learner asked for the test on the level question, and its start didn't go through. */
    @Test
    fun startFailed() =
        shoot(
            "start-failed",
            FakeOnboardingApi().apply {
                placement = NOT_STARTED
                writeFailure = ApiException(ApiError.Network)
            },
            asked = true,
        )

    @Test
    fun unavailable() = shoot("unavailable", FakeOnboardingApi().apply { placement = placementOf(status = "unavailable", next = null) })

    @Test
    fun failedOpen() =
        shoot(
            "failed-open",
            FakeOnboardingApi().apply {
                placementGate =
                    CompletableDeferred<Unit>().apply {
                        completeExceptionally(
                            IOException("offline"),
                        )
                    }
            },
        )

    @Test
    fun result() = shoot("result", closing(focusOf(), lessonsSkipped = 0, sessionQuestions = "on")) { seeResult() }

    /** A small phone at twice the text size: each subject's answers move under its name. */
    @Test
    @Config(qualifiers = "w320dp-h1600dp-xxhdpi")
    fun resultNarrowAtTwiceTheFontSize() {
        RuntimeEnvironment.setFontScale(2f)
        shoot("result-narrow-font200", closing(focusOf(), lessonsSkipped = 0, sessionQuestions = "on")) { seeResult() }
    }

    @Test
    fun resultLessonsSkipped() = shoot("result-lessons-skipped", closing(focusOf(), sessionQuestions = "on")) { seeResult() }

    @Test
    fun resultNoFocus() = shoot("result-no-focus", closing(focus = null)) { seeResult() }

    @Test
    fun resultFromBasics() = shoot("result-from-basics", closing(focus = null, lessonsSkipped = 0)) { seeResult() }

    @Test
    fun planResult() = shoot("plan-result", closing(focusOf(state = "current"), sessionQuestions = "on"), onPlan = true) { seeResult() }

    /** Tall enough to show the plan's rows under every subject. */
    @Test
    @Config(qualifiers = "w411dp-h2200dp-xxhdpi")
    fun planResultWhole() =
        shoot("plan-result-whole", closing(focusOf(state = "handPicked"), sessionQuestions = "on"), onPlan = true) { seeResult() }

    @Test
    fun planResultPaused() =
        shoot("plan-result-paused", closing(focusOf(state = "current"), sessionQuestions = "paused"), onPlan = true) {
            seeResult()
        }

    @Test
    fun planResultHandPicked() = shoot("plan-result-hand-picked", closing(focusOf(state = "handPicked")), onPlan = true) { seeResult() }

    @Test
    fun planResultDeclined() = shoot("plan-result-declined", closing(focusOf(state = "declined")), onPlan = true) { seeResult() }

    @Test
    fun planResultSuggested() = shoot("plan-result-suggested", closing(focusOf(state = "suggested")), onPlan = true) { seeResult() }

    @Test
    fun planResultCovered() = shoot("plan-result-covered", closing(focus = null), onPlan = true) { seeResult() }

    @Test
    fun proposal() = shoot("proposal", closing(focusOf(state = "proposed", proposal = PROPOSAL)), onPlan = true) { seeResult() }

    @Test
    fun proposalApplied() =
        shoot("proposal-applied", closing(focusOf(state = "proposed", proposal = PROPOSAL)), onPlan = true) {
            seeResult()
            tap(appString(R.string.focustest_update_plan))
        }

    @Test
    fun proposalNotNow() =
        shoot("proposal-not-now", closing(focusOf(state = "proposed", proposal = PROPOSAL)), onPlan = true) {
            seeResult()
            tap(appString(R.string.focustest_not_now))
        }

    /** Over an exam's test question inside a session; the second one after "Not today" didn't save. */
    @Test
    fun sessionNote() =
        sheet("session-note") {
            PlacementNote(notToday = NotToday(failed = false) {})
            PlacementNote(notToday = NotToday(failed = true) {})
            PlacementNote()
        }

    private fun sheet(
        name: String,
        content: @Composable ColumnScope.() -> Unit,
    ) {
        compose.setContent {
            ZoonkTheme(darkTheme = dark) {
                Surface {
                    Column(Modifier.padding(24.dp), verticalArrangement = Arrangement.spacedBy(24.dp), content = content)
                }
            }
        }
        write(name)
    }

    private val dark get() = theme == "dark"

    /** The test's top the flow last reported, whose ✕ holds "Stop and use my answers". */
    private var sitting: Sitting? = null

    /** "Stop and use my answers" from the sheet behind ✕, which this page draws without its frame. */
    private fun seeResult() {
        compose.runOnIdle {
            sitting
                ?.asking
                ?.stop
                ?.onStop
                ?.invoke()
        }
        compose.waitForIdle()
    }

    private fun tap(text: String) {
        compose.onNodeWithText(text).performScrollTo().tapForRender()
        compose.waitForIdle()
    }

    private fun shoot(
        name: String,
        api: FakeOnboardingApi,
        onPlan: Boolean = false,
        asked: Boolean = false,
        steps: () -> Unit = {},
    ) {
        compose.setContent {
            ZoonkTheme(darkTheme = dark) {
                Surface {
                    val cache = remember { AppCache(FakeSession(SESSION), CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)) }
                    val store = remember { OnboardingStore(api, cache, FakeSession(SESSION)) { SignInResult.SignedIn } }
                    val plans = remember { PlanStore(FakePlanApi(), cache) }
                    val questions = remember { SessionQuestionsModel(unusedFocusTests(cache), java.util.UUID.fromString(GOAL_ID)) }
                    Page {
                        FocusTestFlow(
                            GOAL_ID,
                            subject = "Federal Court Analyst",
                            store,
                            plans,
                            GenerationRun(),
                            onRetryRun = null,
                            onSitting = { sitting = it },
                            plan = if (onPlan) OnPlan(onChangeFocus = {}, questions = questions, startOnOpen = false) else null,
                            asked = asked,
                        )
                    }
                }
            }
        }
        compose.waitForIdle()
        steps()
        write(name)
    }

    private fun write(name: String) {
        compose.waitForIdle()
        // An open sheet draws in its own window over the page's.
        val bitmap =
            compose
                .onAllNodes(isRoot())
                .onLast()
                .captureRender()
                .asAndroidBitmap()
        val file = File(folder, "$name-$theme.png").apply { parentFile?.mkdirs() }
        writeRender(file, bitmap)
        println("Screenshot ${file.path}")
    }

    @Composable
    private fun Page(content: @Composable ColumnScope.() -> Unit) {
        BoxWithConstraints(Modifier.fillMaxSize()) {
            val height = maxHeight
            Box(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), contentAlignment = Alignment.TopCenter) {
                Column(
                    Modifier
                        .widthIn(max = 640.dp)
                        .fillMaxWidth()
                        .heightIn(min = height)
                        .padding(horizontal = 24.dp, vertical = 16.dp),
                    verticalArrangement = Arrangement.spacedBy(24.dp),
                    content = content,
                )
            }
        }
    }

    companion object {
        @JvmStatic
        @ParameterizedRobolectricTestRunner.Parameters(name = "{0}")
        fun themes() = listOf(arrayOf<Any>("light"), arrayOf<Any>("dark"))

        private val SESSION = AuthenticatedSession("ana", "token-a", "local-a")

        /** An open sitting's way to the result. */
        private const val QUESTION =
            """
            {"context":null,"image":null,"itemId":"2b3c4d5e-6f70-4a81-9b2c-3d4e5f607182","skillId":"5d6e7f80-9a1b-4c2d-8e3f-4a5b6c7d8e9f",
             "visual":null,"format":"trueFalse","options":null,"question":"An administrative act is presumed lawful until it is shown otherwise."}
            """

        private val NOT_STARTED = placementOf(next = null, focusTest = focusTestOf())

        private fun answered(sitting: String) = focusTestOf(asked = 6, sitting = sitting, offer = null, checkpoint = focusCheckpointOf())

        private val RESUMING = placementOf(next = QUESTION.trimIndent(), answered = 6, focusTest = answered(focusSittingOf(answered = 6)))

        /** Start opens [sitting] on its next question. */
        private fun startable(sitting: String) =
            FakeOnboardingApi().apply {
                placement = NOT_STARTED
                this.sitting =
                    { placementOf(next = QUESTION.trimIndent(), focusTest = focusTestOf(asked = 3, sitting = sitting, offer = null)) }
            }

        /** Stopping the open sitting closes it with [focus] as its result. */
        private fun closing(
            focus: String?,
            lessonsSkipped: Int = 14,
            sessionQuestions: String = "off",
        ) = FakeOnboardingApi().apply {
            placement = RESUMING
            completion =
                completionOf(
                    focusTestOf(
                        asked = 6,
                        offer = focusOfferOf(minutes = 10),
                        checkpoint = focusCheckpointOf(lessonsSkipped, focus),
                        sessionQuestions = sessionQuestions,
                    ),
                )
        }

        /** A focus on two subjects: the second gains a lesson but starts later, since the first takes its slot; Statistics gives some up. */
        private const val PROPOSAL =
            """
            {"behind":null,"canApply":true,"canUndo":true,"createdAt":"2026-11-11T12:00:00.000Z","days":null,
             "effect":{"endDateAfter":"2026-12-10","endDateBefore":"2026-12-10","lessonsAdded":0,"lessonsRemoved":2,
              "areaStarts":[{"area":"Mathematics","after":"2026-11-20","before":"2026-11-17"}],
              "areaEnds":[{"area":"Administrative law","after":"2026-11-28","before":"2026-11-27","lessonsGained":1},
               {"area":"Mathematics","after":"2026-12-02","before":"2026-11-28","lessonsGained":1}],
              "areaLessons":[{"area":"Statistics","after":3,"before":6}]},
             "examDocument":"guide","id":"6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1d01","kind":"edited","lessonsSkipped":0,"officialDate":null,"quote":"quote-shown",
             "operations":[{"kind":"focusAreas","areas":["Administrative law","Mathematics"]}],"reason":null,"seen":false,
             "source":"focusTest","status":"proposed","todaySession":null}
            """
    }
}
