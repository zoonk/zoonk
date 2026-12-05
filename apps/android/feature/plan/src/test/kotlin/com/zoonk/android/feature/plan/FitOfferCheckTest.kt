package com.zoonk.android.feature.plan

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.getUnclippedBoundsInRoot
import androidx.compose.ui.test.hasStateDescription
import androidx.compose.ui.test.junit4.ComposeContentTestRule
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.zoonk.android.R
import com.zoonk.android.app.shell.GoalSwitch
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.FakeSession
import com.zoonk.android.data.WritingRuns
import com.zoonk.android.data.writingWaits
import com.zoonk.android.navigation.rememberAppNavigator
import com.zoonk.android.ui.components.SuggestionLayout
import com.zoonk.android.ui.testing.appPlural
import com.zoonk.android.ui.testing.appString
import com.zoonk.android.ui.theme.ZoonkTheme
import com.zoonk.api.ApiJson
import com.zoonk.api.models.PlanChangePreview
import com.zoonk.api.models.PlanEffect
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** The fit offer's card on a later day, where Add to plan checks today's numbers first. */
@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "w411dp-h891dp")
class FitOfferCheckTest {
    @get:Rule
    val compose: ComposeContentTestRule = createComposeRule()

    private val api = FakePlanApi()
    private val summary = learnerSummary()
    private val offer =
        """"fitOffer":{"canApply":false,"fits":false,"operations":[{"kind":"fitLessons"}],"effect":{"lessonsAdded":6,""" +
            """"lessonsRemoved":0,"topicsAdded":[{"area":"Web apps","topics":["Flask","Django","FastAPI"]}]}}"""
    private val plan = plan(offer)
    private var page by mutableStateOf(PlanPageState(summary.goals.first(), plan, summary))
    private val store =
        PlanStore(
            api,
            AppCache(
                FakeSession(AuthenticatedSession("ana", "token-a", "local-a")),
                CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate),
            ),
        )
    private val viewModel =
        PlanViewModel(
            store,
            page.goal.id,
            writingWaits(WritingRuns(write = "writeSetupLessons", ready = "setupLessonsReady")),
            PlanNavigationModel(GoalSwitch { true }),
        )
    private var shown by mutableStateOf(true)
    private var cardWidth by mutableStateOf(411.dp)

    @Test
    fun closingTheSuggestionWhileItChecksAddsNothing() {
        val held = CompletableDeferred<Unit>()
        api.previewGate = held
        api.preview = checked(plan.fitOffer!!.effect)
        show()

        compose.onNodeWithText(appString(R.string.plan_add_to_my_plan)).performClick()
        compose.onNode(hasStateDescription(appString(R.string.plan_checking_changes))).assertExists()
        shown = false
        compose.waitForIdle()
        held.complete(Unit)
        compose.waitForIdle()

        assertEquals(emptyList<List<PlanOp>>(), api.changes)
        assertEquals(PlanPreviewState.Idle, viewModel.slotPreview.value)
    }

    @Test
    fun leavingThePlanWhileItChecksAddsNothingAfterThePlanWasReadAgain() {
        val held = CompletableDeferred<Unit>()
        api.previewGate = held
        api.preview = checked(plan.fitOffer!!.effect)
        show()

        compose.onNodeWithText(appString(R.string.plan_add_to_my_plan)).performClick()
        page = page.copy(plan = plan(""""estimate":{"remainingHours":9,"totalHours":12},$offer"""))
        store.plan[page.goal.id].update { it.copy(plan = page.plan) }
        compose.waitForIdle()
        shown = false
        compose.waitForIdle()
        held.complete(Unit)
        compose.waitForIdle()

        assertEquals(emptyList<List<PlanOp>>(), api.changes)
        assertEquals(PlanPreviewState.Idle, viewModel.slotPreview.value)
    }

    @Test
    fun notNowWhileItChecksPutsTheOfferOffAndAddsNothing() {
        val held = CompletableDeferred<Unit>()
        api.previewGate = held
        api.preview = checked(plan.fitOffer!!.effect)
        show()

        compose.onNodeWithText(appString(R.string.plan_add_to_my_plan)).performClick()
        compose.onNodeWithText(appString(R.string.plan_not_now)).performClick()
        held.complete(Unit)
        compose.waitForIdle()

        assertTrue(SlotItem.FitLessons(plan.fitOffer!!).key in viewModel.slotState.dismissed)
        assertEquals(PlanPreviewState.Idle, viewModel.slotPreview.value)
        assertEquals(emptyList<List<PlanOp>>(), api.changes)
    }

    @Test
    fun aCheckThatFindsTheSameNumbersMovesNothingOnTheCard() {
        val checkHeld = CompletableDeferred<Unit>()
        val addHeld = CompletableDeferred<Unit>()
        val operations = plan.fitOffer!!.operations.map { it.op }
        api.previewGate = checkHeld
        api.preview = checked(plan.fitOffer!!.effect)
        operations.forEach { api.gates[it] = addHeld }
        show()
        val before = layout()

        compose.onNodeWithText(appString(R.string.plan_add_to_my_plan)).performClick()
        val during = layout()
        checkHeld.complete(Unit)
        compose.waitForIdle()
        val after = layout()

        assertEquals(before, during)
        assertEquals(before, after)
        addHeld.complete(Unit)
        compose.waitForIdle()
        assertEquals(listOf(operations), api.changes)
    }

    @Test
    fun aFailedCheckAtLargeTextLeavesTheButtonsWhereTheyWere() {
        RuntimeEnvironment.setFontScale(2f)
        val held = CompletableDeferred<Unit>()
        api.previewGate = held
        api.preview = PlanChangePreview(finishDate = null, effect = null, feasibility = null, ready = false, unchanged = false)
        show()
        val before = compose.onNodeWithText(appString(R.string.plan_not_now)).getUnclippedBoundsInRoot()

        compose.onNodeWithText(appString(R.string.plan_add_to_my_plan)).performClick()
        held.complete(Unit)
        compose.waitForIdle()

        compose.onNodeWithText(appString(R.string.plan_try_again)).assertExists()
        assertEquals(before, compose.onNodeWithText(appString(R.string.plan_not_now)).getUnclippedBoundsInRoot())
    }

    @Test
    @GraphicsMode(GraphicsMode.Mode.NATIVE)
    fun aCardMadeNarrowerAndWideAgainKeepsNoRoomFromTheNarrowWidth() {
        RuntimeEnvironment.setFontScale(2f)
        show()
        val wide = layout()

        cardWidth = 220.dp
        compose.waitForIdle()
        cardWidth = 411.dp
        compose.waitForIdle()

        assertEquals(wide, layout())
    }

    /** The card's height and where Not now sits, which a state change must leave as they are. */
    private fun layout() =
        compose.onNodeWithTag(CARD).getUnclippedBoundsInRoot() to
            compose.onNodeWithText(appString(R.string.plan_not_now)).getUnclippedBoundsInRoot()

    @Test
    fun otherNumbersTodaySaySoAndTheirCountTitlesTheCard() {
        api.preview = checked(ApiJson.decodeFromString<PlanEffect>(effect(""""lessonsAdded":4""")))
        show()

        compose.onNodeWithText(appString(R.string.plan_add_to_my_plan)).performClick()

        compose.onNodeWithText(appString(R.string.plan_effect_numbers_different)).assertExists()
        compose.onNodeWithText(appPlural(R.plurals.plan_more_lessons_fit, 4, 4)).assertExists()
        compose.onNodeWithText(appString(R.string.plan_apply)).assertIsEnabled()
        assertEquals(emptyList<List<PlanOp>>(), api.changes)
    }

    private fun checked(effect: PlanEffect) =
        PlanChangePreview(finishDate = null, effect = effect, feasibility = null, ready = true, unchanged = false)

    private fun show() {
        api.shownPlan = page.plan
        runBlocking(Dispatchers.Main.immediate) { store.plan[page.goal.id].refresh() }
        compose.setContent {
            ZoonkTheme {
                val preview by viewModel.slotPreview.collectAsState()
                val pending by viewModel.pending.collectAsState()
                if (shown) {
                    val navigator = rememberAppNavigator()
                    Box(Modifier.width(cardWidth).testTag(CARD)) {
                        FitLessonsSuggestion(
                            SlotItem.FitLessons(page.plan.fitOffer!!),
                            Slot(
                                page,
                                PlanEdits(pending = pending, change = viewModel::change, outcomes = viewModel.outcomes),
                                PlanLinks(navigator, page),
                                SlotHost(
                                    preview = preview,
                                    clearPreview = viewModel::clearSlotPreview,
                                    addFitOffer = { viewModel.addFitOffer(page.plan, it) },
                                ),
                                viewModel.slotState,
                                SuggestionLayout.Panel,
                                SlotFocus(),
                            ),
                        )
                    }
                }
            }
        }
    }

    private companion object {
        const val CARD = "card"
    }
}
