package com.zoonk.android.feature.session

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.ui.components.LearnKind
import com.zoonk.android.ui.components.LineStop
import com.zoonk.android.ui.components.NextStopState
import com.zoonk.android.ui.components.StageKicker
import com.zoonk.android.ui.components.StageObject
import com.zoonk.android.ui.components.StopsLine
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.api.models.StudyBlock

@Composable
fun UpNextLine(
    steps: List<DayStep>,
    nextPosition: Long?,
    state: NextStopState,
) {
    val shown = steps.filter { it.status != StudyBlock.Status.SKIPPED }
    val done = shown.count { it.status == StudyBlock.Status.COMPLETED }
    val locale = currentLocale()
    StageObject {
        StopsLine(
            stops = shown.map { LineStop(it.learnKind, it.status == StudyBlock.Status.COMPLETED) },
            next = shown.indexOfFirst { it.position == nextPosition },
            label =
                pluralStringResource(
                    R.plurals.session_day_done,
                    done,
                    formatNumber(done.toDouble(), locale),
                    formatNumber(shown.size.toDouble(), locale),
                ),
            state = state,
        )
    }
}

@Composable
fun UpNextKicker(step: DayStep) {
    val kind = kindName(step.learnKind)
    StageKicker(chip = kind.takeUnless { it == blockTitle(step) }, detail = formatMinutes(step.estimatedMinutes.toInt(), currentLocale()))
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
        },
    )
