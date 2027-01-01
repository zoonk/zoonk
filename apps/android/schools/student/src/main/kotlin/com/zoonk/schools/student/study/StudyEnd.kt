package com.zoonk.schools.student.study

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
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
import androidx.compose.ui.semantics.semantics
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
                .verticalScroll(rememberBarScrollState())
                .centeredTaskColumn()
                .padding(vertical = 16.dp),
            Arrangement.spacedBy(32.dp),
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(24.dp)) {
                BuddyCheer()
                StepTitle(title)
            }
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
    EndPage(title, navigator, onClose, header, actions) {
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

/** Each answer is one mark, so the row is as long as what they did. */
@Composable
internal fun AnswerMarks(finished: FinishLessonOutputFinished) {
    val done = MaterialTheme.colorScheme.tertiary
    val again = MaterialTheme.zoonk.warning
    val teacher = MaterialTheme.colorScheme.onSurface
    Column(verticalArrangement = Arrangement.spacedBy(20.dp)) {
        Marks(finished.right.toInt(), ZoonkR.drawable.ic_check, done, R.plurals.school_study_right)
        Marks(finished.wrong.toInt(), ZoonkR.drawable.ic_replay, again, R.plurals.school_study_again)
        Marks(finished.waiting.toInt(), ZoonkR.drawable.ic_mail, teacher, R.plurals.school_study_for_teacher)
    }
}

@Composable
private fun Marks(
    count: Int,
    icon: Int,
    color: Color,
    words: Int,
) {
    if (count == 0) return
    val size = 28.dp * glyphScale()
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            repeat(count) {
                Box(Modifier.size(size).background(color, CircleShape), Alignment.Center) {
                    Icon(painterResource(icon), contentDescription = null, Modifier.size(size * GLYPH), MaterialTheme.colorScheme.surface)
                }
            }
        }
        Text(
            pluralStringResource(words, count, count),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyMedium,
        )
    }
}

private const val GLYPH = 0.6f
