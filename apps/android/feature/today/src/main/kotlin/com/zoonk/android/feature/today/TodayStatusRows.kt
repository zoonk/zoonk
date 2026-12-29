package com.zoonk.android.feature.today

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.missions.DailyMissionsTomorrow
import com.zoonk.android.feature.missions.MissionRows
import com.zoonk.android.feature.missions.MissionsRow
import com.zoonk.android.feature.missions.OnboardingMissionsRow
import com.zoonk.android.feature.missions.OnboardingMissionsSheet
import com.zoonk.android.feature.missions.current
import com.zoonk.android.feature.missions.known
import com.zoonk.android.feature.missions.over
import com.zoonk.android.feature.session.DayMission
import com.zoonk.android.feature.session.MissionOpens
import com.zoonk.android.feature.subscription.LessonAllowance
import com.zoonk.android.feature.subscription.ShownAllowance
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.characters.Buddy
import com.zoonk.android.ui.characters.BuddyCrop
import com.zoonk.android.ui.components.AllowanceCells
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.PlaceMark
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.SheetRow
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.comesBackDay
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.OnboardingMissions

/**
 * Main's `TodayStatusRows`: the free lessons when few are left, the missions, and the week. Each opens a sheet titled by its
 * row while the page is one column; [beside] the page, the missions and the week are drawn in full.
 */
@Composable
internal fun TodayStatusRows(
    model: TodayModel,
    aside: TodayAsideState,
    beside: Boolean,
    modifier: Modifier = Modifier,
) {
    if (beside) {
        TodayStatusFull(model, aside, modifier)
        return
    }
    val missions = model.read.missions
    Column(modifier) {
        model.allowance?.let {
            LimitRow(it, aside.sheets.limit) { aside.navigate(AppRoute.Subscription) }
            HorizontalDivider()
        }
        PageMissionStatus(model, aside, Modifier.bleed(LIST_ITEM_INSET)) { HorizontalDivider() }
        val onboarding = model.onboardingMissions
        if (onboarding != null && aside.missions != null) {
            OnboardingMissionsRow(onboarding, aside.buddy, aside.buddyName, Modifier.bleed(LIST_ITEM_INSET)) {
                aside.sheets.onboardingMissions.value = true
            }
            HorizontalDivider()
        } else if (model.dailyMissionsTomorrow) {
            DailyMissionsTomorrow(Modifier.bleed(LIST_ITEM_INSET))
            HorizontalDivider()
        } else if (missions.isNotEmpty()) {
            MissionsRow(
                missions.count(DayMission::done),
                missions.size,
                aside.buddy,
                Modifier.bleed(LIST_ITEM_INSET),
                aside.sheets.missions,
            ) {
                MissionRows(
                    missions,
                    aside.buddy,
                    aside.buddyName,
                    onOpen = aside.onMission,
                    startsEnabled = aside.canStart(),
                    opening = { it.tap != null && it.tap == aside.pending() },
                    openFailed = { it.tap != null && it.tap == aside.failed() },
                )
            }
            HorizontalDivider()
        }
        TodayWeekRow(model.read.week, aside.weeklyRecap, Modifier.bleed(LIST_ITEM_INSET), aside.navigate, aside.sheets.week)
    }
}

@Composable
private fun TodayStatusFull(
    model: TodayModel,
    aside: TodayAsideState,
    modifier: Modifier,
) {
    val missions = model.read.missions
    val locale = currentLocale()
    Column(modifier, verticalArrangement = Arrangement.spacedBy(36.dp)) {
        model.allowance?.let { LimitRow(it, aside.sheets.limit) { aside.navigate(AppRoute.Subscription) } }
        PageMissionStatus(model, aside, Modifier.bleed(LIST_ITEM_INSET))
        val onboarding = model.onboardingMissions
        if (onboarding != null && aside.missions != null) {
            OnboardingMissionsRow(onboarding, aside.buddy, aside.buddyName, Modifier.bleed(LIST_ITEM_INSET)) {
                aside.sheets.onboardingMissions.value = true
            }
        } else if (model.dailyMissionsTomorrow) {
            DailyMissionsTomorrow(Modifier.bleed(LIST_ITEM_INSET))
        } else if (missions.isNotEmpty()) {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Buddy(aside.buddy, Modifier.size(20.dp), crop = BuddyCrop.Face)
                    SectionHeader(
                        stringResource(R.string.today_missions_row),
                        Modifier.weight(1f),
                        detail =
                            stringResource(
                                R.string.missions_done_of,
                                formatNumber(missions.count(DayMission::done).toDouble(), locale),
                                formatNumber(missions.size.toDouble(), locale),
                            ),
                    )
                }
                MissionRows(
                    missions,
                    aside.buddy,
                    aside.buddyName,
                    onOpen = aside.onMission,
                    startsEnabled = aside.canStart(),
                    opening = { it.tap != null && it.tap == aside.pending() },
                    openFailed = { it.tap != null && it.tap == aside.failed() },
                )
            }
        }
        TodayWeekRow(model.read.week, aside.weeklyRecap, Modifier, aside.navigate, aside.sheets.week, full = true)
    }
}

/** The onboarding missions' sheet, drawn once above the panes, so unfolding keeps the mission and the step being skipped in it. */
@Composable
internal fun TodayOnboardingMissionsSheet(
    model: TodayModel,
    aside: TodayAsideState,
) {
    var open by aside.sheets.onboardingMissions
    val missions = model.onboardingMissions ?: return
    val actions = aside.missions ?: return
    if (open) OnboardingMissionsSheet(missions, aside.buddyName, actions, onDismiss = { open = false })
}

/** Filling one's own page, over the missions; [after] draws only under a row that shows. */
@Composable
private fun PageMissionStatus(
    model: TodayModel,
    aside: TodayAsideState,
    modifier: Modifier,
    after: @Composable () -> Unit = {},
) {
    val mission = model.pageMission ?: return
    val offer = aside.page ?: return
    PageMissionRow(mission, offer, modifier) { aside.sheets.page.value = true }
    after()
}

/** The sheet of one's own page, above the panes as the missions' is. */
@Composable
internal fun TodayPageMissionSheet(
    model: TodayModel,
    aside: TodayAsideState,
) {
    var open by aside.sheets.page
    val mission = model.pageMission ?: return
    val offer = aside.page ?: return
    if (open) PageMissionSheet(mission, offer, aside.navigate, onDismiss = { open = false })
}

/** The onboarding missions while one this app can show is still open. */
internal val TodayModel.onboardingMissions: OnboardingMissions?
    get() =
        today.onboardingMissions
            ?.takeUnless { it.over }
            ?.known()
            ?.takeIf { it.current != null }

/** The day the onboarding missions end, read from Today or from the write that ended them. */
private val TodayModel.dailyMissionsTomorrow: Boolean get() = today.dailyMissionsTomorrow || today.onboardingMissions?.over == true

private val DayMission.tap: TodayTap? get() = (opens as? MissionOpens.Stop)?.let { TodayTap.Mission(it.stop.key) }

/** The free lessons, from three left: cells, then what's left or the day more come back. */
@Composable
private fun LimitRow(
    shown: ShownAllowance,
    opened: MutableState<Boolean>,
    onSubscribe: () -> Unit,
) {
    val label = stringResource(R.string.limit_free_lessons)
    val locale = currentLocale()
    val whenWords =
        shown.limit?.let { comesBackDay(it) }
            ?: pluralStringResource(R.plurals.limit_left, shown.left, formatNumber(shown.left.toDouble(), locale))

    SheetRow(
        title = label,
        row = { open ->
            ListRow(
                headline = { Text(label) },
                modifier = Modifier.bleed(LIST_ITEM_INSET),
                onClick = open,
                leading = { PlaceMark(R.drawable.ic_lock) },
                meta = {
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                        AllowanceCells(shown.left, shown.total)
                        Text(
                            whenWords,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            style = MaterialTheme.zoonkType.data.withTabularFigures(),
                        )
                    }
                },
            )
        },
        opened = opened,
        footer = { close ->
            Button(onClick = {
                close()
                onSubscribe()
            }, Modifier.fillMaxWidth()) { Text(stringResource(R.string.subscription_subscribe)) }
        },
    ) { LessonAllowance(shown) }
}
