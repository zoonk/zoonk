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
    next: GoalNextView.OnSet,
    state: NextStopState = NextStopState.Ready,
    stop: SetStop? = next.next,
    title: String? = null,
    line: String? = null,
    content: (@Composable () -> Unit)? = null,
) {
    if (stop == null) return
    val stops = if (stop.kind == StopKind.Review) next.rows else next.set.stops
    StageObject {
        StopsLine(
            stops = stops.map { it.lineStop },
            next = stops.indexOf(stop),
            label = setProgressWords(next.set.stops.map { it.status }),
            state = state,
            goesOn = next.following != null,
        )
    }
    // Held, its kind and minutes would belong to a lesson the screen doesn't offer.
    if (state != NextStopState.Locked) {
        StageKicker(
            chip = kindName(stop.kind.learnKind).takeUnless { stop.title == null },
            detail = stop.minutes?.let { formatMinutes(it, currentLocale()) },
        )
    }
    StageTitle(title ?: stopTitle(stop))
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
