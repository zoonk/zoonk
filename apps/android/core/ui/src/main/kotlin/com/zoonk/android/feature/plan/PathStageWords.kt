package com.zoonk.android.feature.plan

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.api.models.PathStageEnd

/** Main's `usePathStageText`: a stage and how far it is, the one sentence TalkBack hears for its name, count and bar. */
@Composable
fun pathStageWords(stage: PathStageView): String {
    val locale = currentLocale()
    return pluralStringResource(
        R.plurals.plan_stage_spoken,
        stage.lessonsTotal,
        formatNumber(stage.number.toDouble(), locale),
        formatNumber(stage.lessonsDone.toDouble(), locale),
        formatNumber(stage.lessonsTotal.toDouble(), locale),
    )
}

/** "5 of 12": a stage's lessons done of its total. */
@Composable
fun stageCount(
    done: Int,
    total: Int,
): String {
    val locale = currentLocale()
    return stringResource(R.string.plan_done_of_total, formatNumber(done.toDouble(), locale), formatNumber(total.toDouble(), locale))
}

/** "12 lessons". */
@Composable
fun lessonCount(count: Int): String = pluralStringResource(R.plurals.plan_lesson_count, count, count)

/** Main's `useLessonsToStageEnd`: how many lessons are left in the stage, counted to the Trickster while his fight is still to come. */
@Composable
fun lessonsToStageEnd(stage: PathStageView): String {
    val count = stage.lessonsLeft
    val end = stage.end
    return if (end?.kind == PathStageEnd.Kind.TRICKSTER && end.state == PathStageEnd.State.TODO) {
        pluralStringResource(R.plurals.story_lessons_to_trickster, count, count)
    } else {
        pluralStringResource(R.plurals.story_lessons_left, count, count)
    }
}

/** Main's `usePathStagesName`: a run of finished stages under one row, "Stages 1–3". */
@Composable
fun stagesName(
    first: Long,
    last: Long,
): String {
    val locale = currentLocale()
    return stringResource(R.string.plan_stages_range, formatNumber(first.toDouble(), locale), formatNumber(last.toDouble(), locale))
}

/** Main's `NumberTile`: the next stage's number on an ink tile, leading the card that names it; words beside it say it for TalkBack. */
@Composable
fun NumberTile(
    number: Long,
    modifier: Modifier = Modifier,
) {
    val colors = MaterialTheme.colorScheme
    Box(
        modifier
            .clearAndSetSemantics {}
            .height(TILE)
            .defaultMinSize(minWidth = TILE)
            .background(colors.onSurface, RoundedCornerShape(10.dp))
            .padding(horizontal = 4.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            formatNumber(number.toDouble(), currentLocale()),
            color = colors.surface,
            style =
                MaterialTheme.typography.titleSmall
                    .copy(fontWeight = FontWeight.SemiBold)
                    .withTabularFigures(),
            maxLines = 1,
        )
    }
}

private val TILE = 36.dp
