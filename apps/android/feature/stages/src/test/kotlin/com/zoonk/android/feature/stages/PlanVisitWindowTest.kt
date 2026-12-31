package com.zoonk.android.feature.stages

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.Box
import androidx.compose.material3.SnackbarHost
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.mutableStateOf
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
import com.zoonk.android.app.shell.GoalSwitch
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.testing.registerTestActivity
import com.zoonk.android.ui.testing.setWindowQualifiers
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.models.GoalNumber
import com.zoonk.api.models.GoalStages
import com.zoonk.api.models.Plan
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

@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp")
class PlanVisitWindowTest {
    @get:Rule
    val rule: ComposeTestRule = createEmptyComposeRule()

    private lateinit var scenario: ActivityScenario<PlanVisitTestActivity>

    @After
    fun close() = scenario.close()

    @Test
    fun aFailedKeepStudyingShowsInTheWindowRecreatedWhileItSaved() {
        val held = CompletableDeferred<Unit>()
        val plans = FakePlanApi().apply { gates[PlanOp.FullCourse(true)] = held }
        show(plans, plan(PAST_EXAM))
        rule.onNodeWithText(appString(R.string.plan_keep_studying)).performClick()
        scenario.recreate()
        plans.changeFailure = ApiException(ApiError.Network)
        held.complete(Unit)

        rule.onNodeWithText(appString(R.string.plan_save_failed)).assertIsDisplayed()
    }

    @Test
    fun aBuddyDecisionAndItsFailureSurviveResizeButNotLeavingPlan() = decide(fails = true)

    @Test
    fun aBuddyDecisionAndItsUndoSurviveResizeButNotLeavingPlan() = decide(fails = false)

    private fun decide(fails: Boolean) {
        val plans = FakePlanApi()
        if (fails) plans.decisionFailure = ApiException(ApiError.Network)
        val proposal = planChange(status = "proposed")
        show(plans, plan().copy(buddyProposals = listOf(proposal)))
        val result = appString(if (fails) R.string.tutor_plan_change_failed else R.string.tutor_plan_change_undo)
        val apply = appString(R.string.plan_apply)

        fun leaveAndReturn() {
            rule.runOnIdle { PlanVisitTest.visible.value = false }
            rule.runOnIdle { PlanVisitTest.visible.value = true }
            rule.onNodeWithText(result).assertDoesNotExist()
        }

        val first = CompletableDeferred<Unit>().also { plans.decisionGate = it }
        rule.onNodeWithText(apply).performClick()
        setWindowQualifiers("w1280dp-h900dp")
        scenario.recreate()
        first.complete(Unit)
        rule.onNodeWithText(result).assertIsDisplayed()
        setWindowQualifiers("w411dp-h891dp")
        scenario.recreate()
        rule.onNodeWithText(result).assertIsDisplayed()
        leaveAndReturn()

        val second = CompletableDeferred<Unit>().also { plans.decisionGate = it }
        rule.onNodeWithText(apply).performClick()
        leaveAndReturn()
        second.complete(Unit)
        rule.onNodeWithText(result).assertDoesNotExist()
    }

    private fun show(
        plans: FakePlanApi,
        plan: Plan,
    ) {
        registerTestActivity<PlanVisitTestActivity>()
        val application = RuntimeEnvironment.getApplication()
        val cache =
            AppCache(
                FakeSession(AuthenticatedSession("ana", "token-a", "local-a")),
                CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate),
            )
        val store = PlanStore(plans, cache)
        val summary = learnerSummary(kind = "exam", title = "ENEM")
        val page = PlanPageState(summary.goals.first(), plan, summary)
        PlanVisitTest.app = AppContainer.preview(application)
        PlanVisitTest.app.plans.stages[page.goal.id].replace(
            GoalStages(page.goal.id, GoalNumber(1, 1, 1.0, null), emptyList(), emptyList()),
        )
        PlanVisitTest.page = page
        PlanVisitTest.viewModel =
            PlanViewModel(store, page.goal.id, PlanNavigationModel(GoalSwitch { true }))
        PlanVisitTest.farTopics = FarTopicViewModel(store, page.goal.id)
        PlanVisitTest.visible.value = true
        scenario = ActivityScenario.launch(PlanVisitTestActivity::class.java)
    }
}

/** What outlives [PlanVisitTestActivity]'s recreations, as the app's container and a navigation entry's view models do. */
object PlanVisitTest {
    val visible = mutableStateOf(true)
    lateinit var app: AppContainer
    lateinit var page: PlanPageState
    lateinit var viewModel: PlanViewModel
    lateinit var farTopics: FarTopicViewModel
}

class PlanVisitTestActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            if (!PlanVisitTest.visible.value) return@setContent
            ZoonkTheme {
                val snackbars = rememberWindowSnackbars(PlanVisitTest.app.snackbars)
                val navigator = rememberAppNavigator()

                CompositionLocalProvider(LocalSnackbarHostState provides snackbars) {
                    Box {
                        // As the Plan screen does around its page.
                        VisitOf(PlanVisitTest.viewModel.visit)
                        PlanEvents(PlanVisitTest.viewModel, PlanVisitTest.app.snackbars)
                        PlanPage(
                            PlanVisitTest.page,
                            PlanVisitTest.app,
                            navigator,
                            PlanVisitTest.viewModel,
                            PlanVisitTest.farTopics,
                            focus = null,
                        )
                        SnackbarHost(snackbars, Modifier.align(Alignment.BottomCenter))
                    }
                }
            }
        }
    }
}

/** An exam whose day has passed. */
private const val PAST_EXAM =
    """"examDate":{"date":"2026-01-20","earlierNotice":false,"estimated":false,"namedMonth":false,"noSitting":null,""" +
        """"noticeDay":null,"over":true}"""
