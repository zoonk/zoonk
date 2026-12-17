package com.zoonk.android.feature.story

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.plan.NumberTile
import com.zoonk.android.feature.plan.lessonCount
import com.zoonk.android.feature.plan.stageName
import com.zoonk.android.feature.session.learnKind
import com.zoonk.android.feature.session.lineStop
import com.zoonk.android.feature.session.setProgressWords
import com.zoonk.android.feature.session.stopKindName
import com.zoonk.android.ui.characters.ActReaction
import com.zoonk.android.ui.characters.BuddyAct
import com.zoonk.android.ui.characters.BuddyActor
import com.zoonk.android.ui.characters.BuddyExpression
import com.zoonk.android.ui.components.LineStop
import com.zoonk.android.ui.components.StageObject
import com.zoonk.android.ui.components.StageReadout
import com.zoonk.android.ui.components.StageReadouts
import com.zoonk.android.ui.components.StageTitle
import com.zoonk.android.ui.components.StopsLine
import com.zoonk.android.ui.components.stageFigure
import com.zoonk.android.ui.components.stageIsShort
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonkType

/** The finished block as a line of checks running on to what follows it. Only what was earned gets a readout. */
@Composable
internal fun BlockDoneScreen(
    beat: StoryBeat.Block,
    map: (@Composable () -> Unit)?,
) {
    val following = beat.nextKind?.let { LineStop(it.learnKind, LineStop.State.Onto) }
    StageObject {
        Box(Modifier.padding(bottom = if (stageIsShort()) 0.dp else 16.dp)) {
            StopsLine(
                stops = beat.stops.map { lineStop(it.kind, it.status) } + listOfNotNull(following),
                next = NO_STOP,
                label = setProgressWords(beat.stops.map { it.status }),
                large = true,
                through = following != null,
            )
        }
    }
    StageTitle(
        beat.title ?: beat.stops
            .firstOrNull()
            ?.let { stopKindName(it.kind) }
            .orEmpty(),
    )

    PathReadouts(beat.lessonsDone, beat.brainPower)
    map?.let {
        Box(Modifier.padding(top = 16.dp).fillMaxWidth()) { it() }
    }
}

/** A stage completed by a practice, a call or its last lesson, under the buddy; a fight's win has its own showdown. */
@Composable
internal fun ColumnScope.StageWonScreen(
    beat: StoryBeat.StageWon,
    buddy: MomentBuddy,
    arrives: Boolean,
) {
    PathStageComplete(beat.stage) {
        BuddyActor(
            buddy.look,
            Modifier.size(storyBuddySize()),
            expression = BuddyExpression.Happy,
            reaction = ActReaction(BuddyAct.Cheer, 0).takeIf { arrives },
        )
    }
}

/** Main's `PathStageComplete`: a stage of the plan completed, under whoever is there for it, then the stage that comes next. */
@Composable
internal fun ColumnScope.PathStageComplete(
    stage: WonPathStage,
    figure: @Composable () -> Unit,
) {
    StageObject { figure() }
    StageTitle(stringResource(R.string.story_stage_complete, stage.number))
    PathReadouts(stage.lessonsDone, stage.brainPower)
    stage.next?.let { NextPathStageCard(it, Modifier.padding(top = if (stageIsShort()) 16.dp else 32.dp)) }
}

/** The stage that comes next: its number, its first chapter and how long it is. */
@Composable
private fun NextPathStageCard(
    next: NextPathStage,
    modifier: Modifier,
) {
    val name = stageName(next.number)
    Surface(
        modifier.fillMaxWidth(),
        shape = RoundedCornerShape(ZoonkRadius.xl),
        color = MaterialTheme.colorScheme.surfaceContainerLow,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
    ) {
        Row(
            Modifier.padding(16.dp).semantics(mergeDescendants = true) {},
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            NumberTile(next.number, current = true, size = 36.dp, radius = 10.dp, style = MaterialTheme.typography.titleSmall)
            Text(
                next.title,
                Modifier.weight(1f).semantics { contentDescription = "$name, ${next.title}" },
                style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.SemiBold),
            )
            Text(lessonCount(next.lessons), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.zoonkType.data)
        }
    }
}

@Composable
private fun PathReadouts(
    lessonsDone: Int,
    brainPower: Long,
) {
    val readouts = listOf(lessonsDone > 0, brainPower > 0).count { it }
    if (readouts == 0) return
    StageReadouts(readouts) {
        if (lessonsDone > 0) {
            StageReadout(pluralStringResource(R.plurals.story_lessons_done, lessonsDone)) {
                Text(formatNumber(lessonsDone.toDouble(), currentLocale()), style = stageFigure().withTabularFigures())
            }
        }
        if (brainPower > 0) StageBrainPower(brainPower)
    }
}

private const val NO_STOP = -1
