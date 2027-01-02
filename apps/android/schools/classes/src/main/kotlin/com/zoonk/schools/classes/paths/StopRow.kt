package com.zoonk.schools.classes.paths

import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.OutlinedIconButton
import com.zoonk.android.ui.components.PageSection
import com.zoonk.android.ui.components.bleed
import com.zoonk.schools.R
import com.zoonk.schools.api.models.FoundStop
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.data.PathsAsked
import com.zoonk.schools.ui.OutsideMark
import com.zoonk.schools.ui.rememberOpenSchoolPage
import com.zoonk.android.R as ZoonkR

internal enum class StopAction(
    @param:DrawableRes val icon: Int,
    @param:StringRes val words: Int,
) {
    Add(ZoonkR.drawable.ic_add, R.string.school_path_add),
    TakeOut(ZoonkR.drawable.ic_remove, R.string.school_path_take_out),
}

/** Puts an activity on a path, or takes it out. */
@Composable
internal fun StopButton(
    does: StopAction,
    title: String,
    busy: Boolean = false,
    onClick: () -> Unit,
) = OutlinedIconButton(onClick, busy = busy) { Icon(painterResource(does.icon), stringResource(does.words, title)) }

/** How long a lesson takes, how many questions a practice has, or that nobody wrote it yet. */
@Composable
private fun FoundStop.line(): String =
    when {
        state == FoundStop.State.MAKING -> {
            stringResource(R.string.school_path_being_made)
        }

        state == FoundStop.State.MISSING -> {
            stringResource(R.string.school_path_kind_not_made, stopKind(kind == FoundStop.Kind.PRACTICE))
        }

        kind == FoundStop.Kind.PRACTICE -> {
            pluralStringResource(R.plurals.school_path_practice_questions, itemIds.size, itemIds.size)
        }

        else -> {
            stringResource(R.string.school_path_lesson_minutes, minutes ?: 0)
        }
    }

/** One activity that isn't given yet: what it is, opened to be seen as a student would, and what can be done with it here. */
@Composable
internal fun StopRow(
    stop: FoundStop,
    /** The page a lesson on the website goes back to at its end. */
    asked: PathsAsked,
    classSubjectId: String,
    app: SchoolsContainer,
    action: (@Composable () -> Unit)?,
) {
    var isOpen by rememberSaveable(stop.key) { mutableStateOf(false) }
    val web = rememberOpenSchoolPage()
    val lessonId = stop.lessonId
    val canOpen = stop.state == FoundStop.State.READY
    val isPractice = lessonId == null
    Column {
        StopLine(
            stop.shown(),
            stop.line(),
            onClick =
                when {
                    !canOpen -> null
                    lessonId != null -> ({ web(asked.lessonPath(lessonId, classSubjectId)) })
                    else -> ({ isOpen = !isOpen })
                },
            expanded = if (canOpen && isPractice) isOpen else null,
            trailing = {
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                    if (canOpen && !isPractice) OutsideMark()
                    action?.invoke()
                }
            },
        )
        if (isOpen && canOpen && isPractice) PracticeQuestions(classSubjectId, stop.itemIds, app)
    }
}

/** An activity in a list: its picture, its name and a [line] about it, beside what can be done with it here. */
@Composable
internal fun StopLine(
    stop: ShownStop,
    line: String,
    onClick: (() -> Unit)? = null,
    expanded: Boolean? = null,
    trailing: (@Composable () -> Unit)?,
) = ByWidth { isNarrow ->
    val picture: @Composable () -> Unit = { StopPicture(stop, 52.dp) }
    if (isNarrow) {
        ListRow(
            headline = picture,
            onClick = onClick,
            expanded = expanded,
            footer = {
                Column {
                    Text(stop.title, color = MaterialTheme.colorScheme.onSurface, style = MaterialTheme.typography.titleSmall)
                    Text(line)
                }
            },
            trailing = trailing,
        )
    } else {
        ListRow(
            headline = { Text(stop.title) },
            onClick = onClick,
            expanded = expanded,
            leading = picture,
            supporting = { Text(line) },
            trailing = trailing,
        )
    }
}

/** With large letters on a phone, a row's words beside a picture or a button have no room left for them. */
@Composable
internal fun ByWidth(content: @Composable (isNarrow: Boolean) -> Unit) =
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        content(maxWidth - LIST_ITEM_INSET * 2 < with(LocalDensity.current) { LETTER.toDp() } * LETTERS_FOR_WORDS)
    }

/** The website's 15rem. Counted in letters, since Android grows a large sp far less than the words it's for. */
private val LETTER = 16.sp
private const val LETTERS_FOR_WORDS = 15

private fun PathsAsked.lessonPath(
    lessonId: String,
    subjectId: String,
): String {
    val from =
        listOfNotNull(
            personIds.takeIf { it.isNotEmpty() }?.let { "for=${it.joinToString(",")}" },
            "path=${classSubjectId ?: 1}",
            skillId?.let { "skill=$it" },
            "subject=$subjectId",
        )
    return "classes/$classId/show/$lessonId?${from.joinToString("&")}"
}

/** What could be added, under what's there. */
@Composable
internal fun MoreStops(rows: @Composable () -> Unit) =
    PageSection(stringResource(R.string.school_path_add_activity)) {
        Column(Modifier.fillMaxWidth().bleed(LIST_ITEM_INSET)) { rows() }
    }
