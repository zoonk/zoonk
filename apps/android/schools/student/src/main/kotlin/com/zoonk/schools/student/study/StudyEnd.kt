package com.zoonk.schools.student.study

import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.StepTitle
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.centeredTaskColumn
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.android.ui.scaffold.rememberBarScrollState
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.LessonIcon
import com.zoonk.schools.R
import com.zoonk.schools.api.models.FinishLessonOutputFinished
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.student.buddy.BuddyCheer
import com.zoonk.schools.ui.KindPicture
import com.zoonk.schools.ui.PictureKind
import com.zoonk.android.R as ZoonkR

/** A page a student's work ends on, with their buddy glad of it: [title], then what came of it. */
@Composable
internal fun EndPage(
    title: String,
    navigator: SchoolNavigator,
    onClose: () -> Unit,
    header: @Composable RowScope.() -> Unit,
    actions: @Composable (main: Modifier) -> Unit,
    /** In the middle of the page, for what has nothing to read. */
    isCentered: Boolean = false,
    content: @Composable ColumnScope.() -> Unit,
) {
    TaskScaffold(
        onClose = onClose,
        actions = {
            header()
            StudyMenu(navigator)
        },
        bottomBar = { TaskActionBar { TaskActions(content = actions) } },
    ) { bars ->
        Column(
            Modifier
                .padding(bars)
                .fillMaxHeight()
                .verticalScroll(rememberBarScrollState())
                .centeredTaskColumn()
                .padding(vertical = 16.dp),
            Arrangement.spacedBy(24.dp, if (isCentered) Alignment.CenterVertically else Alignment.Top),
            if (isCentered) Alignment.CenterHorizontally else Alignment.Start,
        ) {
            BuddyCheer()
            StepTitle(title, textAlign = if (isCentered) TextAlign.Center else TextAlign.Start)
            content()
        }
    }
}

/** What the main button opens, by its picture and its name. */
internal class WhatsNext(
    val title: String,
    val picture: LessonIcon?,
)

/** Where a lesson or a practice ends: what they did and what's next. No score, no prize and nothing to come back for. */
@Composable
internal fun StudyEnd(
    title: String,
    finished: FinishLessonOutputFinished,
    navigator: SchoolNavigator,
    onClose: () -> Unit,
    header: @Composable RowScope.() -> Unit = {},
    goal: @Composable () -> Unit = {},
    next: WhatsNext? = null,
    actions: @Composable (main: Modifier) -> Unit = { main ->
        Button(onClick = onClose, modifier = main) { Text(stringResource(ZoonkR.string.player_done)) }
    },
) {
    EndPage(title, navigator, onClose, header, actions, isCentered = true) {
        AnswerMarks(finished)
        goal()
        if (next != null) {
            Row(
                Modifier.semantics(mergeDescendants = true) {},
                Arrangement.spacedBy(12.dp),
                Alignment.CenterVertically,
            ) {
                KindPicture(PictureKind.Lesson, 48.dp, picture = next.picture)
                Text(next.title, style = MaterialTheme.typography.titleMedium)
            }
        }
    }
}

/** Each answer is one mark, so the row is as long as what they did. How many of each is for TalkBack. */
@Composable
internal fun AnswerMarks(finished: FinishLessonOutputFinished) {
    val right = finished.right.toInt()
    val wrong = finished.wrong.toInt()
    val waiting = finished.waiting.toInt()
    val said =
        listOf(right to R.plurals.school_study_right, wrong to R.plurals.school_study_again, waiting to R.plurals.school_study_for_teacher)
            .filter { (count) -> count > 0 }
            .map { (count, words) -> pluralStringResource(words, count, count) }
            .joinToString()
    FlowRow(
        Modifier.clearAndSetSemantics { contentDescription = said },
        horizontalArrangement = Arrangement.spacedBy(6.dp, Alignment.CenterHorizontally),
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        repeat(right) { Mark(ZoonkR.drawable.ic_check, MaterialTheme.colorScheme.tertiary) }
        repeat(wrong) { Mark(ZoonkR.drawable.ic_replay, MaterialTheme.zoonk.warning) }
        repeat(waiting) { Mark(ZoonkR.drawable.ic_mail, MaterialTheme.colorScheme.onSurface) }
    }
}

@Composable
private fun Mark(
    @DrawableRes icon: Int,
    color: Color,
) {
    val size = 28.dp * glyphScale()
    Box(Modifier.size(size).background(color, CircleShape), Alignment.Center) {
        Icon(painterResource(icon), contentDescription = null, Modifier.size(size * GLYPH), MaterialTheme.colorScheme.surface)
    }
}

private const val GLYPH = 0.6f
