package com.zoonk.android.feature.home

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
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
internal class LearnSheets(
    val limit: MutableState<Boolean>,
    val missions: MutableState<Boolean>,
    val onboardingMissions: MutableState<Boolean>,
    val page: MutableState<Boolean>,
    val week: MutableState<Boolean>,
)

@Composable
internal fun rememberLearnSheets(model: LearnModel): LearnSheets {
    // By whether its row shows, so one that went with its sheet open comes back closed.
    val limit = key(model.allowance != null) { rememberSaveable { mutableStateOf(false) } }
    val missions = key(model.read.missions.isNotEmpty()) { rememberSaveable { mutableStateOf(false) } }
    val onboardingMissions = key(model.onboardingMissions != null) { rememberSaveable { mutableStateOf(false) } }
    val page = key(model.pageMission != null) { rememberSaveable { mutableStateOf(false) } }
    val week = rememberSaveable { mutableStateOf(false) }
    return remember(limit, missions, onboardingMissions, page, week) { LearnSheets(limit, missions, onboardingMissions, page, week) }
}

/** What the aside needs beyond the goal: values the screen reads, and where its rows lead. */
internal class LearnAsideState(
    val buddy: BuddyLook,
    val buddyName: String,
    val notice: @Composable (SuggestionLayout, onDismissed: () -> Unit) -> Unit,
    val sheets: LearnSheets,
    val canStart: () -> Boolean,
    val onMission: (MissionOpens) -> Unit,
    /** The tap Learn waits for and the one that failed, read where a mission row shows them. */
    val pending: () -> LearnTap?,
    val failed: () -> LearnTap?,
    val navigate: (AppRoute) -> Unit,
    /** The onboarding missions' sheet: its steps open their places, and its skips save. */
    val missions: OnboardingMissionActions? = null,
    /** The page Learn offers to fill; null without an account. */
    val page: PageOffer? = null,
    /** What the week adds up to, read once its sheet opens. */
    val weeklyRecap: Resource<WeeklyRecap>? = null,
)

@Composable
internal fun LearnAside(
    model: LearnModel,
    aside: LearnAsideState,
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
            if (!beside) androidx.compose.material3.HorizontalDivider()
            LearnStatusRows(model, aside, beside, Modifier.focusMoveTarget(status))
        }
    }
}

/** The aside beside the page, scrolled on its own. */
@Composable
internal fun LearnAsidePane(
    model: LearnModel,
    aside: LearnAsideState,
) {
    LearnAside(
        model,
        aside,
        beside = true,
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = pageMargin(), vertical = 24.dp),
    )
}

private val ASIDE_GAP = 28.dp
