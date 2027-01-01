package com.zoonk.android.feature.home

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.requiredWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.wrapContentWidth
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.language.LanguagePracticeNotice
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
import com.zoonk.android.feature.session.StopStatus
import com.zoonk.android.feature.session.stopQuestionCount
import com.zoonk.android.feature.session.stopTitle
import com.zoonk.android.feature.session.toPathStop
import com.zoonk.android.feature.subscription.AllowanceLeft
import com.zoonk.android.feature.subscription.LessonAllowance
import com.zoonk.android.feature.subscription.ShownAllowance
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.characters.Buddy
import com.zoonk.android.ui.characters.BuddyCrop
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.EnergyBattery
import com.zoonk.android.ui.components.InlineFailure
import com.zoonk.android.ui.components.KindMark
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.LearnKind
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.PlaceMark
import com.zoonk.android.ui.components.RowPicture
import com.zoonk.android.ui.components.SECTION_TITLE_GAP
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.SheetRow
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.comesBackDay
import com.zoonk.android.ui.components.revealWhenShown
import com.zoonk.android.ui.components.rowMarkSize
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.format.formatPercent
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.LearnQuietRow
import com.zoonk.api.models.OnboardingMissions

/** Main's `HomeEnergy`. */
@Composable
internal fun LearnEnergy(
    aside: LearnAsideState,
    besideLessons: Boolean,
) {
    val energy = aside.buddy.energy ?: return
    val share = energy / PERCENT
    ListRow(
        headline = { Text(stringResource(R.string.stats_energy)) },
        modifier = Modifier.bleed(LIST_ITEM_INSET),
        onClick = { aside.actions.navigate(AppRoute.StatsEnergy) },
        leading = {
            val battery: @Composable (Dp) -> Unit = { EnergyBattery(share.toFloat(), Modifier.requiredWidth(it)) }
            if (besideLessons) {
                RowPicture { battery(rowMarkSize() * 1.5f) }
            } else {
                // Wider than the missions' marks under it, it reaches into the gap after it, so the words start on one edge.
                Box(Modifier.size(rowMarkSize()).wrapContentWidth(Alignment.Start, unbounded = true), contentAlignment = Alignment.Center) {
                    battery(rowMarkSize() * 1.25f)
                }
            }
        },
        meta = {
            Text(
                formatPercent(share, currentLocale()),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.zoonkType.data.withTabularFigures(),
            )
        },
    )
}

@Composable
internal fun LearnMissions(
    model: LearnModel,
    aside: LearnAsideState,
    full: Boolean,
) {
    val missions = model.read.missions
    val onboarding = model.onboardingMissions
    if (onboarding != null && aside.missions != null) {
        OnboardingMissionsRow(onboarding, aside.buddy, aside.buddyName, Modifier.bleed(LIST_ITEM_INSET), besideLessons = !full) {
            aside.sheets.onboardingMissions.value = true
        }
    } else if (model.dailyMissionsTomorrow) {
        DailyMissionsTomorrow(Modifier.bleed(LIST_ITEM_INSET))
    } else if (missions.isNotEmpty()) {
        if (full) {
            val locale = currentLocale()
            Column(verticalArrangement = Arrangement.spacedBy(SECTION_TITLE_GAP)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Buddy(aside.buddy, Modifier.size(20.dp), crop = BuddyCrop.Face)
                    SectionHeader(
                        stringResource(R.string.learn_missions_row),
                        Modifier.weight(1f),
                        detail =
                            stringResource(
                                R.string.missions_done_of,
                                formatNumber(missions.count(DayMission::done).toDouble(), locale),
                                formatNumber(missions.size.toDouble(), locale),
                            ),
                    )
                }
                DailyMissions(missions, aside)
            }
        } else {
            MissionsRow(
                missions.count(DayMission::done),
                missions.size,
                aside.buddy,
                Modifier.bleed(LIST_ITEM_INSET),
                aside.sheets.missions,
                next =
                    missions.firstOrNull { !it.done }?.let {
                        com.zoonk.android.feature.missions
                            .missionName(it, aside.buddyName)
                    },
            ) {
                DailyMissions(missions, aside)
            }
        }
    }
}

@Composable
private fun DailyMissions(
    missions: List<DayMission>,
    aside: LearnAsideState,
) {
    MissionRows(
        missions,
        aside.buddy,
        aside.buddyName,
        onOpen = aside.actions.openMission,
        startsEnabled = aside.actions.canStart(),
        opening = { it.tap != null && it.tap == aside.pending() },
        openFailed = { it.tap != null && it.tap == aside.failed() },
    )
}

/** The onboarding missions' sheet, drawn once above the panes, so unfolding keeps the mission and the step being skipped in it. */
@Composable
internal fun LearnOnboardingMissionsSheet(
    model: LearnModel,
    aside: LearnAsideState,
) {
    var open by aside.sheets.onboardingMissions
    val missions = model.onboardingMissions ?: return
    val actions = aside.missions ?: return
    if (open) OnboardingMissionsSheet(missions, aside.buddyName, actions, onDismiss = { open = false })
}

@Composable
internal fun LearnPageMission(
    model: LearnModel,
    aside: LearnAsideState,
    besideLessons: Boolean,
) {
    val mission = model.pageMission ?: return
    val offer = aside.page ?: return
    PageMissionRow(mission, offer, Modifier.bleed(LIST_ITEM_INSET), besideLessons) { aside.sheets.page.value = true }
}

/** The sheet of one's own page, above the panes as the missions' is. */
@Composable
internal fun LearnPageMissionSheet(
    model: LearnModel,
    aside: LearnAsideState,
) {
    var open by aside.sheets.page
    val mission = model.pageMission ?: return
    val offer = aside.page ?: return
    if (open) PageMissionSheet(mission, offer, aside.actions.navigate, onDismiss = { open = false })
}

/** The onboarding missions while one this app can show is still open. */
internal val LearnModel.onboardingMissions: OnboardingMissions?
    get() =
        learn.onboardingMissions
            ?.takeUnless { it.over }
            ?.known()
            ?.takeIf { it.current != null }

/** The day the onboarding missions end, read from Learn or from the write that ended them. */
private val LearnModel.dailyMissionsTomorrow: Boolean get() = learn.dailyMissionsTomorrow || learn.onboardingMissions?.over == true

private val DayMission.tap: LearnTap? get() = (opens as? MissionOpens.Stop)?.let { LearnTap.Mission(it.stop.key) }

/** The free lessons, from three left: cells, then what's left or the day more come back. */
@Composable
private fun LimitRow(
    shown: ShownAllowance,
    opened: MutableState<Boolean>,
    onSubscribe: () -> Unit,
) {
    val label = stringResource(R.string.limit_free_lessons)
    val back = shown.limit?.let { comesBackDay(it) }

    SheetRow(
        title = label,
        row = { open ->
            ListRow(
                headline = { Text(label) },
                modifier = Modifier.bleed(LIST_ITEM_INSET),
                onClick = open,
                leading = { RowPicture { PlaceMark(R.drawable.ic_lock) } },
                meta = { if (back == null) AllowanceLeft(shown) else AllowanceLeft(shown, back) },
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

@Composable
internal fun QuietRow(
    model: LearnModel,
    aside: LearnAsideState,
) {
    val quiet = model.read.learn.quiet ?: return
    if (quiet.kind == LearnQuietRow.Kind.PRONUNCIATION) {
        LanguagePracticeNotice(model.goalId, aside.pronunciation, aside.actions.navigate)
    }
    if (quiet.kind == LearnQuietRow.Kind.ALLOWANCE) {
        model.allowance?.let { LimitRow(it, aside.sheets.limit) { aside.actions.navigate(AppRoute.Subscription) } }
    }
    val stop = quiet.stop?.toPathStop() ?: return
    val tap = LearnTap.Quiet(stop.key)
    val mistakes = quiet.kind == LearnQuietRow.Kind.MISTAKES
    val detail =
        when {
            !mistakes -> null
            stop.status == StopStatus.Active -> stringResource(R.string.learn_continue_session)
            else -> stopQuestionCount(stop)
        }
    ListRow(
        headline = { Text(if (mistakes) stringResource(R.string.search_practice_mistakes) else stopTitle(stop)) },
        modifier = Modifier.bleed(LIST_ITEM_INSET),
        leading = {
            RowPicture {
                KindMark(if (mistakes) LearnKind.Mistakes else LearnKind.Review)
            }
        },
        meta = detail?.let { { Text(it) } },
        busy = aside.pending() == tap,
        onClick = { aside.actions.start(stop, tap) },
    )
    if (aside.failed() == tap) InlineFailure(stringResource(R.string.learn_step_open_failed), Modifier.revealWhenShown())
}

private const val PERCENT = 100
