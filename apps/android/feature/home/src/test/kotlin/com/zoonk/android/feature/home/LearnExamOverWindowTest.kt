package com.zoonk.android.feature.home

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.material3.SnackbarHost
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.ComposeTestRule
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.app.LocalSnackbarHostState
import com.zoonk.android.app.rememberWindowSnackbars
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.EventTracker
import com.zoonk.android.data.FakeSession
import com.zoonk.android.feature.session.FakeGoalStopApi
import com.zoonk.android.feature.session.GoalStopStore
import com.zoonk.android.feature.session.StopSkipViewModel
import com.zoonk.android.feature.session.learnResponse
import com.zoonk.android.feature.stages.FakePlanApi
import com.zoonk.android.feature.stages.PlanOp
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.registerTestActivity
import com.zoonk.android.ui.theme.ZoonkTheme
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import org.junit.After
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

/** Learn's answer after the exam's date saves in the view model, so a failure it reports reaches the window the learner has then. */
@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp")
class LearnExamOverWindowTest {
    @get:Rule
    val rule: ComposeTestRule = createEmptyComposeRule()

    private lateinit var scenario: ActivityScenario<ExamOverTestActivity>

    @After
    fun close() = scenario.close()

    @Test
    fun aFailedAnswerShowsInTheWindowRecreatedWhileItSaved() {
        registerTestActivity<ExamOverTestActivity>()
        val application = RuntimeEnvironment.getApplication()
        val held = CompletableDeferred<Unit>()
        val plans = FakePlanApi().apply { gates[PlanOp.FullCourse(true)] = held }
        val main = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
        val cache = AppCache(FakeSession(AuthenticatedSession("ana", "token-a", "local-a")), main)
        val learn = learnResponse("exam-over")
        val store = LearnStore(FakeLearnApi(listOf(learn)), cache, main, timeZone = { "UTC" })
        ExamOverTest.app = AppContainer.preview(application)
        ExamOverTest.store = store
        ExamOverTest.read = learn.toRead()
        ExamOverTest.viewModel =
            learnViewModel(cache, store, plans)
        ExamOverTest.skips = StopSkipViewModel(GoalStopStore(FakeGoalStopApi(), cache, store) { "UTC" }, EventTracker {})
        scenario = ActivityScenario.launch(ExamOverTestActivity::class.java)

        rule.onNodeWithText(appString(R.string.plan_keep_studying)).performClick()
        scenario.recreate()
        plans.changeFailure = ApiException(ApiError.Network)
        held.complete(Unit)

        rule.onNodeWithText(appString(R.string.learn_save_failed)).assertIsDisplayed()
    }
}

/** What outlives [ExamOverTestActivity]'s recreations, as the app's container and a navigation entry's view model do. */
object ExamOverTest {
    lateinit var app: AppContainer
    lateinit var store: LearnStore
    lateinit var read: LearnRead.Day
    lateinit var viewModel: LearnViewModel
    lateinit var skips: StopSkipViewModel
}

class ExamOverTestActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            ZoonkTheme {
                val snackbars = rememberWindowSnackbars(ExamOverTest.app.snackbars)

                CompositionLocalProvider(LocalSnackbarHostState provides snackbars) {
                    Box {
                        LearnGoalPage(
                            ExamOverTest.read,
                            ExamOverTest.store.learn,
                            false,
                            ExamOverTest.viewModel,
                            ExamOverTest.skips,
                            rememberAppNavigator(),
                            PaddingValues(),
                            buddy = BuddyLook(),
                            buddyName = "Zu",
                            snackbars = ExamOverTest.app.snackbars,
                            refreshIfChanged = { false },
                            refreshIfLessonsMoved = {},
                            openStep = {},
                        )
                        SnackbarHost(snackbars, Modifier.align(Alignment.BottomCenter))
                    }
                }
            }
        }
    }
}
