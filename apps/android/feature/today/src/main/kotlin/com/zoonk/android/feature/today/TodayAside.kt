package com.zoonk.android.feature.today

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.adaptive.navigationsuite.NavigationSuiteType
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.unit.dp
import com.zoonk.android.app.LocalNavigationSuiteType
import com.zoonk.android.data.Resource
import com.zoonk.android.feature.missions.OnboardingMissionActions
import com.zoonk.android.feature.session.MissionOpens
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.components.LocalSuggestionListGap
import com.zoonk.android.ui.components.SuggestionLayout
import com.zoonk.android.ui.components.focusMoveTarget
import com.zoonk.android.ui.components.rememberMoveFocus
import com.zoonk.android.ui.scaffold.pageMargin
import com.zoonk.api.models.WeeklyRecap

/** Which of the aside's rows have their sheet open, kept above the panes: unfolding moves the rows to another one. */
internal class TodaySheets(
    val limit: MutableState<Boolean>,
    val missions: MutableState<Boolean>,
    val onboardingMissions: MutableState<Boolean>,
    val page: MutableState<Boolean>,
    val week: MutableState<Boolean>,
)

@Composable
internal fun rememberTodaySheets(model: TodayModel): TodaySheets {
    // By whether its row shows, so one that went with its sheet open comes back closed.
    val limit = key(model.allowance != null) { rememberSaveable { mutableStateOf(false) } }
    val missions = key(model.read.missions.isNotEmpty()) { rememberSaveable { mutableStateOf(false) } }
    val onboardingMissions = key(model.onboardingMissions != null) { rememberSaveable { mutableStateOf(false) } }
    val page = key(model.pageMission != null) { rememberSaveable { mutableStateOf(false) } }
    val week = rememberSaveable { mutableStateOf(false) }
    return remember(limit, missions, onboardingMissions, page, week) { TodaySheets(limit, missions, onboardingMissions, page, week) }
}

/** What the aside needs beyond the goal: values the screen reads, and where its rows lead. */
internal class TodayAsideState(
    val buddy: BuddyLook,
    val buddyName: String,
    val practice: @Composable () -> Unit,
    val notice: @Composable (SuggestionLayout, onDismissed: () -> Unit) -> Unit,
    val sheets: TodaySheets,
    val canStart: () -> Boolean,
    val onMission: (MissionOpens) -> Unit,
    /** The tap Today waits for and the one that failed, read where a mission row shows them. */
    val pending: () -> TodayTap?,
    val failed: () -> TodayTap?,
    val navigate: (AppRoute) -> Unit,
    /** The onboarding missions' sheet: its steps open their places, and its skips save. */
    val missions: OnboardingMissionActions? = null,
    /** The page Today offers to fill; null without an account. */
    val page: PageOffer? = null,
    /** What the week adds up to, read once its sheet opens. */
    val weeklyRecap: Resource<WeeklyRecap>? = null,
)

@Composable
internal fun TodayAside(
    model: TodayModel,
    aside: TodayAsideState,
    beside: Boolean,
    modifier: Modifier = Modifier,
) {
    val status = remember { FocusRequester() }
    val moveFocus = rememberMoveFocus()
    Column(modifier, verticalArrangement = Arrangement.spacedBy(ASIDE_GAP)) {
        Column {
            CompositionLocalProvider(LocalSuggestionListGap provides ASIDE_GAP) {
                aside.notice(if (beside) SuggestionLayout.Panel else SuggestionLayout.Line) { moveFocus(status) }
            }
            TodayStatusRows(model, aside, beside, Modifier.focusMoveTarget(status))
        }
        // The drawer's Study places hold the same ways in, as main's sidebar does from `lg`.
        if (LocalNavigationSuiteType.current != NavigationSuiteType.NavigationDrawer) aside.practice()
    }
}

/** The aside beside the page, scrolled on its own. */
@Composable
internal fun TodayAsidePane(
    model: TodayModel,
    aside: TodayAsideState,
) {
    TodayAside(
        model,
        aside,
        beside = true,
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = pageMargin(), vertical = 24.dp),
    )
}

private val ASIDE_GAP = 28.dp
