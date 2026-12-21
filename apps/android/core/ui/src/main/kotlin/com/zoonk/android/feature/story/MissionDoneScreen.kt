package com.zoonk.android.feature.story

import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.buddy.MissionsRing
import com.zoonk.android.feature.missions.onboardingMissionName
import com.zoonk.android.ui.characters.Buddy
import com.zoonk.android.ui.characters.BuddyCrop
import com.zoonk.android.ui.characters.BuddyExpression
import com.zoonk.android.ui.components.StageLabel
import com.zoonk.android.ui.components.StageObject
import com.zoonk.android.ui.components.StageTitle
import com.zoonk.android.ui.components.TagBesideOrUnder
import com.zoonk.android.ui.components.celebrates
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonkType
import kotlinx.coroutines.delay

/**
 * Main's finished mission: its ring from Today, closed in violet, with the buddy inside it, the mission's name and "Mission
 * done", then the mission that follows. Arriving, the last arc fills and the buddy cheers; Reduce Motion shows it closed
 * and still. The sound and taps are the lesson end's `mission`.
 */
@Composable
internal fun ColumnScope.MissionDoneScreen(
    beat: StoryBeat.MissionDone,
    buddy: MomentBuddy,
) {
    val arrives = celebrates()
    var closed by remember { mutableStateOf(!arrives) }
    LaunchedEffect(Unit) {
        if (arrives) {
            delay(FILL_MILLIS)
            closed = true
        }
    }
    val total = beat.total.coerceAtLeast(1)
    StageObject {
        MissionsRing(if (closed) total else total - 1, total, Modifier.size(RING)) {
            Buddy(
                buddy.look,
                Modifier.size(RING * BUDDY_SHARE),
                expression = if (closed && arrives) BuddyExpression.Cheer else buddy.look.everydayExpression,
            )
        }
    }
    StageTitle(onboardingMissionName(beat.mission))
    StageLabel {
        Text(
            stringResource(R.string.story_mission_done),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.titleMedium,
        )
    }
    beat.next?.let { next ->
        val shape = RoundedCornerShape(ZoonkRadius.xl)
        Row(
            Modifier
                .padding(top = 24.dp)
                .widthIn(max = 360.dp)
                .fillMaxWidth()
                .border(1.dp, MaterialTheme.colorScheme.outlineVariant, shape)
                .semantics(mergeDescendants = true) {}
                .padding(16.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            MissionsRing(0, beat.nextSteps.coerceAtLeast(1), Modifier.size(32.dp)) {
                Buddy(buddy.look, Modifier.size(24.dp), crop = BuddyCrop.Face)
            }
            TagBesideOrUnder(
                modifier = Modifier.weight(1f),
                content = {
                    Text(
                        stringResource(R.string.missions_next, onboardingMissionName(next)),
                        fontWeight = FontWeight.SemiBold,
                        style = MaterialTheme.typography.titleSmall,
                    )
                },
                tag = {
                    Text(
                        pluralStringResource(R.plurals.missions_steps, beat.nextSteps, beat.nextSteps),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.zoonkType.data.withTabularFigures(),
                    )
                },
            )
        }
    }
}

private val RING = 200.dp
private const val BUDDY_SHARE = 0.55f
private const val FILL_MILLIS = 350L
