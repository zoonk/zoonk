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
import androidx.compose.ui.unit.Dp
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
    startsEnabled: Boolean = true,
    opening: (DayMission) -> Boolean = { false },
    openFailed: (DayMission) -> Boolean = { false },
) {
    Column {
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
    val waiting = !busy && opens is MissionOpens.Stop && !startsEnabled
    val doneLabel = stringResource(R.string.learn_step_done)

    Row(
        modifier =
            Modifier
                .fillMaxWidth()
                .then(
                    if (opens != null) {
                        Modifier.busyClickable(
                            busy,
                            enabled = !waiting,
                            focusableWhenDisabled = waiting,
                            onClickLabel = missionOpenLabel(mission, buddyName),
                            onClick = { onOpen(opens) },
                        )
                    } else {
                        Modifier
                    },
                ).semantics { if (mission.done) stateDescription = doneLabel }
                .heightIn(min = 48.dp)
                .padding(vertical = 10.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.width(rowMarkSize()), contentAlignment = Alignment.Center) {
            MissionMark(mission.kind, mission.done, buddy)
        }

        Column(Modifier.weight(1f)) {
            Text(
                text = missionName(mission, buddyName),
                color = if (mission.done) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface,
                style = MaterialTheme.typography.titleSmall,
            )
            if (openFailed) StepOpenFailed()
        }

        if (opens != null) BusyContent(busy) { ListRowChevron() }
    }
}

/** A mission's mark: done, the Trickster, the buddy's face, or its kind. */
@Composable
fun MissionMark(
    kind: StudyMission.Kind,
    done: Boolean,
    buddy: BuddyLook,
    size: Dp = rowMarkSize(),
) {
    when {
        done -> DoneMark()
        kind == StudyMission.Kind.CHALLENGE -> Trickster(Modifier.size(size))
        kind == StudyMission.Kind.ASK_BUDDY -> Buddy(buddy, Modifier.size(size), crop = BuddyCrop.Face)
        else -> KindMark(kind.learnKind, Modifier.size(size))
    }
}
