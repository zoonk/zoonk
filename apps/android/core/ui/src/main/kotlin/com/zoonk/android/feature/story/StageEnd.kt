package com.zoonk.android.feature.story

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.session.StopKind
import com.zoonk.android.feature.session.StopStatus
import com.zoonk.android.feature.session.lineStop
import com.zoonk.android.feature.session.setProgressWords
import com.zoonk.android.feature.stages.Road
import com.zoonk.android.feature.stages.RoadStrip
import com.zoonk.android.feature.stages.stageName
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.components.CelebrationScope
import com.zoonk.android.ui.components.StageLabel
import com.zoonk.android.ui.components.StageObject
import com.zoonk.android.ui.components.StageTitle
import com.zoonk.android.ui.components.StopsLine
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.celebrates
import com.zoonk.android.ui.components.stageIsShort
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.format.formatPercent
import com.zoonk.android.ui.theme.ZoonkMotion
import com.zoonk.android.ui.theme.animationsOff
import com.zoonk.android.ui.theme.withTabularFigures
import kotlin.math.roundToInt

@Composable
fun LessonDone(
    stage: Long,
    lessons: List<StopStatus>,
    goalLessonsDone: Int,
    brainPower: Long,
) {
    CelebrationScope(play = celebrates() && !animationsOff()) {
        StageObject {
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(if (stageIsShort()) 12.dp else 24.dp),
            ) {
                Text(stageName(stage), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
                StopsLine(
                    stops = lessons.map { lineStop(StopKind.Lesson, it) },
                    next = -1,
                    label = setProgressWords(lessons),
                    large = true,
                )
            }
        }
        StageTitle(
            pluralStringResource(
                R.plurals.story_goal_lessons_done,
                goalLessonsDone,
                formatNumber(goalLessonsDone.toDouble(), currentLocale()),
            ),
            modifier = Modifier.bleed(8.dp),
        )
        LessonBrainPower(brainPower)
    }
}

/**
 * What a stage's percent is a share of. An exam's says so, or it would read as a score, and a language's
 * names the level. Any other goal can be named by an order ("Understand the stock market"), so its name
 * stays out of the sentence.
 */
sealed interface ShareOf {
    data class Exam(
        val name: String,
    ) : ShareOf

    data class Level(
        val name: String,
    ) : ShareOf

    data object Goal : ShareOf
}

@Composable
fun StageEnd(
    stage: Long,
    road: Road,
    buddy: BuddyLook,
    before: Double,
    after: Double,
    of: ShareOf = ShareOf.Goal,
) {
    val play = celebrates() && !animationsOff()
    val hop = play && !road.finishedAhead(stage)
    val jump = remember(stage, hop) { Animatable(if (hop) 0f else 1f) }
    val count = remember(stage, play) { Animatable(if (play) 0f else 1f) }
    LaunchedEffect(jump, count) {
        if (play) {
            // The rig leaves at frame 5 and lands at frame 15, at 24 frames per second.
            if (hop) jump.animateTo(1f, tween(417, delayMillis = 208, easing = ZoonkMotion.EaseSwing))
            count.animateTo(1f, tween(ZoonkMotion.FILL_MILLIS, easing = ZoonkMotion.EaseOut))
        }
    }
    CelebrationScope(play = play) {
        StageObject {
            RoadStrip(road, buddy, Modifier.bleed(24.dp), fromStage = stage, jump = { jump.value })
        }
    }
    StageTitle(stringResource(R.string.story_stage_complete, stage))
    gainedPercent(before, after)?.let { gain ->
        StageLabel { GoalShare(of, gain) { count.value } }
    }
}

@Composable
private fun shareWords(
    percent: String,
    of: ShareOf,
): String =
    when (of) {
        is ShareOf.Exam -> stringResource(R.string.story_exam_share, percent, of.name)
        is ShareOf.Level -> stringResource(R.string.story_level_share, percent, of.name)
        ShareOf.Goal -> stringResource(R.string.story_goal_share, percent)
    }

@Composable
private fun GoalShare(
    of: ShareOf,
    gain: GainedPercent,
    progress: () -> Float,
) {
    val locale = currentLocale()
    val (start, end, scale, digits) = gain
    val value by remember(start, end, progress) {
        derivedStateOf { start + ((end - start) * progress()).roundToInt() }
    }
    val percent = formatPercent(value.toDouble() / scale, locale, digits, digits)
    val final = shareWords(formatPercent(end.toDouble() / scale, locale, digits, digits), of)
    val words = shareWords(percent, of)
    val figure =
        MaterialTheme.typography.headlineSmall
            .withTabularFigures()
            .copy(color = MaterialTheme.colorScheme.onTertiaryContainer)
    Text(
        buildAnnotatedString {
            append(words)
            val index = words.indexOf(percent)
            if (index >= 0) addStyle(figure.toSpanStyle(), index, index + percent.length)
        },
        Modifier.fillMaxWidth().clearAndSetSemantics { contentDescription = final },
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.typography.bodyLarge,
        textAlign = TextAlign.Center,
    )
}

internal data class GainedPercent(
    val start: Int,
    val end: Int,
    val scale: Int,
    val digits: Int,
)

internal fun gainedPercent(
    before: Double,
    after: Double,
): GainedPercent? {
    if (after < 0.01) return null
    var scale = 100
    for (digits in 0..2) {
        val start = steps(before, scale)
        val end = steps(after, scale)
        if (start != end) return GainedPercent(start, end, scale, digits)
        scale *= 10
    }
    return GainedPercent(steps(before, 100), steps(after, 100), 100, 0)
}

private fun steps(
    share: Double,
    scale: Int,
) = if (share < 1.0) minOf(scale - 1, (share * scale).roundToInt()) else scale
