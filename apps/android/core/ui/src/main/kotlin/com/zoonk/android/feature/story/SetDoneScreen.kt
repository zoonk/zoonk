package com.zoonk.android.feature.story

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.layout
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.session.learnKind
import com.zoonk.android.feature.session.lineStop
import com.zoonk.android.feature.session.setProgressWords
import com.zoonk.android.feature.session.stopKindName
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
import com.zoonk.android.ui.theme.withTabularFigures

/** The finished set as a line of checks running on to what follows it. Only what was earned gets a readout. */
@Composable
internal fun SetDoneScreen(beat: StoryBeat.SetDone) {
    val following = beat.nextKind?.let { LineStop(it.learnKind) }
    StageObject {
        Box(Modifier.padding(bottom = if (stageIsShort()) 0.dp else 16.dp)) {
            StopsLine(
                stops = beat.stops.map { lineStop(it.kind, it.status) } + listOfNotNull(following),
                next = NO_STOP,
                label = setProgressWords(beat.stops.map { it.status }),
                modifier = if (following != null) Modifier.reachPastEnd(24.dp) else Modifier,
                large = true,
                goesOn = following != null,
            )
        }
    }
    StageTitle(
        beat.title ?: beat.stops
            .firstOrNull()
            ?.let { stopKindName(it.kind) }
            .orEmpty(),
    )

    val readouts = listOf(beat.lessonsDone > 0, beat.brainPower > 0).count { it }
    if (readouts == 0) return
    StageReadouts(readouts) {
        if (beat.lessonsDone > 0) {
            StageReadout(pluralStringResource(R.plurals.story_lessons_done, beat.lessonsDone)) {
                Text(formatNumber(beat.lessonsDone.toDouble(), currentLocale()), style = stageFigure().withTabularFigures())
            }
        }
        if (beat.brainPower > 0) StageBrainPower(beat.brainPower)
    }
}

/** The path leaves the screen: it runs through the stage's margin at its end. */
private fun Modifier.reachPastEnd(margin: Dp): Modifier =
    layout { measurable, constraints ->
        val extra = margin.roundToPx()
        val placeable =
            measurable.measure(
                constraints.copy(minWidth = constraints.maxWidth + extra, maxWidth = constraints.maxWidth + extra),
            )
        layout(placeable.width - extra, placeable.height) { placeable.placeRelative(0, 0) }
    }

private const val NO_STOP = -1
