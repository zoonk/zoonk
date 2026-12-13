package com.zoonk.android.feature.story

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.session.NextLevel
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.LearnKind
import com.zoonk.android.ui.components.LineStop
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.StageKicker
import com.zoonk.android.ui.components.StageObject
import com.zoonk.android.ui.components.StageText
import com.zoonk.android.ui.components.StageTitle
import com.zoonk.android.ui.components.StopsLine
import com.zoonk.android.ui.components.bleed
import com.zoonk.api.models.NextLevelCourse

/**
 * Where a finished goal goes on: the path from its flag to a new first stop, then the offer. It draws on a start-aligned
 * `Stage`, in a story and as a finished goal's Today; "Keep going" belongs to the screen's bar. Related courses, which nothing
 * continues, are rows that open each one.
 */
@Composable
fun NextLevelOffer(
    offer: NextLevel,
    onCourse: (NextLevelCourse) -> Unit,
) {
    val related = offer is NextLevel.Related
    StageObject {
        // Related courses aren't a next level, so the line ends on the finish flag.
        StopsLine(
            stops = if (related) FINISHED_PATH.dropLast(1) else FINISHED_PATH,
            next = if (related) -1 else FINISHED_PATH.lastIndex,
            label = null,
            goesOn = !related,
        )
    }
    when (offer) {
        is NextLevel.Level -> {
            StageKicker(chip = stringResource(R.string.story_next_level), detail = null)
            StageTitle(offer.title)
            StageText(stringResource(R.string.story_next_level_line))
        }

        is NextLevel.Aim -> {
            StageKicker(chip = stringResource(R.string.story_next_level), detail = null)
            StageTitle(stringResource(R.string.story_next_level_aim, offer.to))
            StageText(stringResource(R.string.story_next_level_line))
        }

        is NextLevel.Related -> {
            StageTitle(stringResource(R.string.story_next_level_related))
        }
    }
    NextCourseRows(offer, Modifier.padding(top = 16.dp), onCourse)
}

@Composable
fun NextCourseRows(
    offer: NextLevel,
    modifier: Modifier = Modifier,
    onCourse: (NextLevelCourse) -> Unit,
) {
    val courses =
        when (offer) {
            is NextLevel.Level -> listOfNotNull(offer.field)
            is NextLevel.Related -> offer.courses
            is NextLevel.Aim -> emptyList()
        }
    if (courses.isEmpty()) return
    Column(modifier.fillMaxWidth().bleed(LIST_ITEM_INSET)) {
        courses.forEachIndexed { index, course ->
            if (index > 0) HorizontalDivider(Modifier.padding(horizontal = LIST_ITEM_INSET))
            ListRow(
                headline = { Text(course.title) },
                onClick = { onCourse(course) },
                leading = { MarkIcon(R.drawable.ic_menu_book) },
                supporting = if (offer is NextLevel.Level) ({ Text(stringResource(R.string.plan_full_course)) }) else null,
            )
        }
    }
}

private val FINISHED_PATH =
    listOf(
        LineStop(LearnKind.Lesson, LineStop.State.Done),
        LineStop(LearnKind.Lesson, LineStop.State.Done),
        LineStop(LearnKind.Lesson, LineStop.State.Finish),
        LineStop(LearnKind.Lesson),
    )
