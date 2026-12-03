package com.zoonk.android.feature.missions

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedCard
import androidx.compose.material3.PlainTooltip
import androidx.compose.material3.RichTooltip
import androidx.compose.material3.Text
import androidx.compose.material3.TooltipAnchorPosition
import androidx.compose.material3.TooltipBox
import androidx.compose.material3.TooltipDefaults
import androidx.compose.material3.rememberTooltipState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.collapse
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.expand
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.session.DayMission
import com.zoonk.android.feature.session.MissionOpens
import com.zoonk.android.feature.session.StepOpenFailed
import com.zoonk.android.ui.characters.Buddy
import com.zoonk.android.ui.characters.BuddyCrop
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.characters.Trickster
import com.zoonk.android.ui.components.BusyContent
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.KindMark
import com.zoonk.android.ui.components.ListRowChevron
import com.zoonk.android.ui.components.busyClickable
import com.zoonk.android.ui.components.celebrates
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.theme.ZoonkMotion
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.StudyMission

@Composable
fun MissionRows(
    missions: List<DayMission>,
    buddy: BuddyLook,
    buddyName: String,
    onOpen: (MissionOpens) -> Unit,
    modifier: Modifier = Modifier,
    opening: (DayMission) -> Boolean = { false },
    openFailed: (DayMission) -> Boolean = { false },
    weeklyCall: Boolean = false,
) {
    Column(modifier) {
        missions.forEachIndexed { index, mission ->
            if (index > 0) HorizontalDivider()
            MissionRow(mission, buddy, buddyName, opening(mission), openFailed(mission), weeklyCall, onOpen)
        }
    }
}

@Composable
private fun MissionRow(
    mission: DayMission,
    buddy: BuddyLook,
    buddyName: String,
    busy: Boolean,
    openFailed: Boolean,
    weeklyCall: Boolean,
    onOpen: (MissionOpens) -> Unit,
) {
    val opens = mission.opens?.takeIf { !mission.done && mission.waitReason == null }

    MissionListRow(
        name = missionName(mission, buddyName, weeklyCall),
        line = if (mission.done) null else missionStepLine(mission),
        done = mission.done,
        muted = mission.done || mission.waitReason != null,
        mark = { MissionMark(mission.kind, mission.done, buddy) },
        openLabel = missionOpenLabel(mission, buddyName),
        onOpen = opens?.let { { onOpen(it) } },
        busy = busy,
        openFailed = openFailed,
    )
}

/** A mission's mark when no block of the day stands for it: done, the Trickster, the buddy's face, or its kind. */
@Composable
fun MissionMark(
    kind: StudyMission.Kind,
    done: Boolean,
    buddy: BuddyLook,
) {
    when {
        done -> DoneMark()
        kind == StudyMission.Kind.CHALLENGE -> Trickster(Modifier.size(20.dp))
        kind == StudyMission.Kind.ASK_BUDDY -> Buddy(buddy, Modifier.size(16.dp), crop = BuddyCrop.Face)
        else -> KindMark(kind.learnKind)
    }
}

/** One row of the day's missions or the buddy's first steps: its mark, name and line, opening where it leads. */
@Composable
fun MissionListRow(
    name: String,
    line: String?,
    done: Boolean,
    muted: Boolean,
    mark: @Composable () -> Unit,
    openLabel: String?,
    onOpen: (() -> Unit)?,
    modifier: Modifier = Modifier,
    busy: Boolean = false,
    openFailed: Boolean = false,
    trailing: (@Composable () -> Unit)? = null,
) {
    val doneLabel = stringResource(R.string.today_step_done)
    val chevron = onOpen != null && trailing == null

    Row(
        modifier =
            modifier
                .fillMaxWidth()
                .then(
                    if (onOpen != null) {
                        Modifier.busyClickable(busy, onClickLabel = openLabel, onClick = onOpen)
                    } else {
                        Modifier
                    },
                ).semantics { if (done) stateDescription = doneLabel }
                .heightIn(min = 48.dp)
                .padding(vertical = 10.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.width(20.dp), contentAlignment = Alignment.Center) { BusyContent(busy && !chevron, mark) }

        Column(Modifier.weight(1f)) {
            Text(
                text = name,
                color = if (muted) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface,
                style = MaterialTheme.typography.titleSmall,
            )
            if (openFailed) StepOpenFailed()
            line?.let {
                Text(
                    it,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodySmall,
                )
            }
        }

        trailing?.invoke()
        if (chevron) BusyContent(busy) { ListRowChevron() }
    }
}

/** The amount shows the unit's short form; a hover or a long press names the unit in full, and a tap opens the level page. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun BrainPowerReward(
    points: String,
    earned: Boolean,
    onLevel: () -> Unit,
) {
    val amount = stringResource(R.string.missions_points, points)
    val name = stringResource(R.string.missions_brain_power)
    val spoken = stringResource(R.string.moment_brain_power, points)

    TooltipBox(
        positionProvider = TooltipDefaults.rememberTooltipPositionProvider(TooltipAnchorPosition.Above),
        tooltip = { PlainTooltip { Text(name) } },
        state = rememberTooltipState(),
    ) {
        Row(
            modifier =
                Modifier
                    .clip(MaterialTheme.shapes.small)
                    .clickable(role = Role.Button, onClick = onLevel)
                    .clearAndSetSemantics { contentDescription = spoken }
                    .heightIn(min = 32.dp)
                    .padding(horizontal = 4.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            // brainText, since the page's color on brain is under AA in light.
            val fill = MaterialTheme.zoonk.brainText
            Row(
                modifier =
                    if (earned) {
                        Modifier
                            .clip(MaterialTheme.shapes.extraSmall)
                            .background(fill)
                            .padding(horizontal = 6.dp, vertical = 2.dp)
                    } else {
                        Modifier
                    },
                horizontalArrangement = Arrangement.spacedBy(4.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Icon(
                    painterResource(if (earned) R.drawable.ic_check else R.drawable.ic_psychology),
                    contentDescription = null,
                    modifier = Modifier.size(14.dp),
                    tint = if (earned) MaterialTheme.colorScheme.surface else MaterialTheme.zoonk.brain,
                )
                Text(
                    text = amount,
                    color = if (earned) MaterialTheme.colorScheme.surface else MaterialTheme.zoonk.brainText,
                    fontWeight = FontWeight.SemiBold,
                    style = MaterialTheme.zoonkType.data.withTabularFigures(),
                )
            }
            Text(
                stringResource(R.string.missions_brain_power_short),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodySmall,
            )
        }
    }
}
