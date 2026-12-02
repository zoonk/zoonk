package com.zoonk.android.feature.today

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.zoonk.android.feature.session.DayMission
import com.zoonk.android.feature.session.DayStep
import com.zoonk.android.feature.session.MissionOpens
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.components.LocalSuggestionListGap
import com.zoonk.android.ui.components.SuggestionLayout

/** What the aside needs beyond the day: values the screen reads, and where its rows lead. */
internal class TodayAsideState(
    val buddy: BuddyLook,
    val buddyName: String,
    val practice: @Composable () -> Unit,
    val notice: @Composable (SuggestionLayout) -> Unit,
    val onMission: (MissionOpens) -> Unit,
    /** The tap Today waits for and the one that failed, read where a mission row shows them. */
    val pending: () -> TodayTap?,
    val failed: () -> TodayTap?,
    val navigate: (AppRoute) -> Unit,
)

/** The week's side of Today: the notice, where the learner stands as rows, then the ways to practice anytime. */
@Composable
internal fun TodayAside(
    model: TodayDayModel,
    aside: TodayAsideState,
    beside: Boolean,
    modifier: Modifier = Modifier,
) {
    Column(modifier, verticalArrangement = Arrangement.spacedBy(ASIDE_GAP)) {
        Column {
            CompositionLocalProvider(LocalSuggestionListGap provides ASIDE_GAP) {
                aside.notice(if (beside) SuggestionLayout.Panel else SuggestionLayout.Line)
            }
            TodayStatusRows(model, aside)
        }
        // Beside the page, the drawer's Study places hold the same ways in.
        if (!beside) aside.practice()
    }
}

/** The aside beside the page, scrolled on its own. */
@Composable
internal fun TodayAsidePane(
    model: TodayDayModel,
    aside: TodayAsideState,
) {
    TodayAside(
        model,
        aside,
        beside = true,
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 24.dp, vertical = 24.dp),
    )
}

internal fun TodayDayModel.blockOf(mission: DayMission): DayStep? {
    val opens = mission.opens as? MissionOpens.Block ?: return null
    return day.steps.firstOrNull { if (opens.blockId != null) it.id == opens.blockId else it.position == opens.position }
}

internal fun TodayDayModel.missionTap(mission: DayMission): TodayTap? = blockOf(mission)?.let { TodayTap.Mission(it.position) }

private val ASIDE_GAP = 28.dp
