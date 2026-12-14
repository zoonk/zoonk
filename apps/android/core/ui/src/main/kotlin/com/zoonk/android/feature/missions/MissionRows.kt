package com.zoonk.android.feature.missions

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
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
import com.zoonk.android.ui.components.rowMarkSize
import com.zoonk.api.models.StudyMission

@Composable
fun MissionRows(
    missions: List<DayMission>,
    buddy: BuddyLook,
    buddyName: String,
    onOpen: (MissionOpens) -> Unit,
    modifier: Modifier = Modifier,
    startsEnabled: Boolean = true,
    opening: (DayMission) -> Boolean = { false },
    openFailed: (DayMission) -> Boolean = { false },
) {
    Column(modifier) {
        missions.forEachIndexed { index, mission ->
            if (index > 0) HorizontalDivider()
            MissionRow(mission, buddy, buddyName, opening(mission), startsEnabled, openFailed(mission), onOpen)
        }
    }
}

@Composable
private fun MissionRow(
    mission: DayMission,
    buddy: BuddyLook,
    buddyName: String,
    busy: Boolean,
    startsEnabled: Boolean,
    openFailed: Boolean,
    onOpen: (MissionOpens) -> Unit,
) {
    val opens = mission.opens?.takeUnless { mission.done }

    MissionListRow(
        name = missionName(mission, buddyName),
        done = mission.done,
        mark = { MissionMark(mission.kind, mission.done, buddy) },
        openLabel = missionOpenLabel(mission, buddyName),
        onOpen = opens?.let { { onOpen(it) } },
        busy = busy,
        waiting = !busy && opens is MissionOpens.Stop && !startsEnabled,
        openFailed = openFailed,
    )
}

/** A mission's mark: done, the Trickster, the buddy's face, or its kind. */
@Composable
fun MissionMark(
    kind: StudyMission.Kind,
    done: Boolean,
    buddy: BuddyLook,
) {
    when {
        done -> DoneMark()
        kind == StudyMission.Kind.CHALLENGE || kind == StudyMission.Kind.WEEKLY_CHALLENGE -> Trickster(Modifier.size(rowMarkSize()))
        kind == StudyMission.Kind.ASK_BUDDY -> Buddy(buddy, Modifier.size(rowMarkSize()), crop = BuddyCrop.Face)
        else -> KindMark(kind.learnKind)
    }
}

@Composable
private fun MissionListRow(
    name: String,
    done: Boolean,
    mark: @Composable () -> Unit,
    openLabel: String?,
    onOpen: (() -> Unit)?,
    busy: Boolean,
    waiting: Boolean,
    openFailed: Boolean,
) {
    val doneLabel = stringResource(R.string.today_step_done)

    Row(
        modifier =
            Modifier
                .fillMaxWidth()
                .then(
                    if (onOpen != null) {
                        Modifier.busyClickable(
                            busy,
                            enabled = !waiting,
                            focusableWhenDisabled = waiting,
                            onClickLabel = openLabel,
                            onClick = onOpen,
                        )
                    } else {
                        Modifier
                    },
                ).semantics { if (done) stateDescription = doneLabel }
                .heightIn(min = 48.dp)
                .padding(vertical = 10.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.width(rowMarkSize()), contentAlignment = Alignment.Center) { mark() }

        Column(Modifier.weight(1f)) {
            Text(
                text = name,
                color = if (done) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface,
                style = MaterialTheme.typography.titleSmall,
            )
            if (openFailed) StepOpenFailed()
        }

        if (onOpen != null) BusyContent(busy) { ListRowChevron() }
    }
}
