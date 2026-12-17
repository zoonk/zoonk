package com.zoonk.android.feature.session

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.ui.components.LearnKind
import com.zoonk.android.ui.components.NextStopState
import com.zoonk.android.ui.components.StageKicker
import com.zoonk.android.ui.components.StageObject
import com.zoonk.android.ui.components.StageText
import com.zoonk.android.ui.components.StageTitle
import com.zoonk.android.ui.components.StopsLine
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatMinutes

/**
 * Up next on a goal's set: its stops as a line with the next one large, then what the next one is. The day's Review joins the
 * line only while it's the next. It draws on a start-aligned `Stage`; [content] follows the title and its line, which the
 * stop gives unless [title] or [line] says something else, and gives none while it isn't ready.
 */
@Composable
fun UpNextStop(
    next: GoalNextView,
    state: NextStopState = NextStopState.Ready,
    stop: SetStop? = next.next,
    title: String? = null,
    line: String? = null,
    content: (@Composable () -> Unit)? = null,
) {
    if (stop == null) return
    val set = (next as? GoalNextView.OnSet)?.takeIf { stop.turnId == null }
    val stops =
        when {
            set == null -> listOf(stop)
            stop.kind == StopKind.Review -> set.setRows
            else -> set.set.stops
        }
    val progress = setProgressWords((set?.set?.stops ?: stops).map { it.status })
    val kind = kindName(stop.kind.learnKind)
    val label = if (state == NextStopState.Locked || kind == stopTitle(stop)) progress else "$progress · $kind"
    StageObject {
        StopsLine(
            stops = stops.map { it.lineStop },
            next = stops.indexOf(stop),
            label = label,
            state = state,
            goesOn = set?.following != null,
        )
    }
    if (state != NextStopState.Locked) {
        stop.minutes?.let { StageKicker(chip = null, detail = formatMinutes(it, currentLocale())) }
    }
    StageTitle(title ?: stopTitle(stop), readOnShow = false)
    (line ?: stopLine(stop).takeIf { state == NextStopState.Ready || stop.kind == StopKind.Mock })?.let { StageText(it) }
    content?.invoke()
}

@Composable
fun kindName(kind: LearnKind): String =
    stringResource(
        when (kind) {
            LearnKind.Lesson -> R.string.story_kind_lesson
            LearnKind.Review -> R.string.story_kind_review
            LearnKind.Practice -> R.string.story_kind_practice
            LearnKind.Mistakes -> R.string.story_kind_mistakes
            LearnKind.Mock -> R.string.story_kind_mock
            LearnKind.Challenge -> R.string.story_kind_challenge
            LearnKind.Essay -> R.string.story_kind_writing
            LearnKind.Conversation -> R.string.story_kind_call
            LearnKind.MindMap -> R.string.story_kind_mind_maps
            LearnKind.Test -> R.string.session_stop_test
        },
    )
