package com.zoonk.schools.classes.paths

import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.feature.questions.ItemLine
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.OutlinedIconButton
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.PageSection
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.schools.R
import com.zoonk.schools.api.models.FoundStop
import com.zoonk.schools.api.models.StopQuestion
import com.zoonk.schools.data.PathsAsked
import com.zoonk.schools.data.PathsStore
import com.zoonk.schools.ui.DidNotLoad
import com.zoonk.schools.ui.OutsideMark
import com.zoonk.schools.ui.rememberOpenSchoolPage
import kotlinx.coroutines.launch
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
    paths: PathsStore,
    action: (@Composable () -> Unit)?,
) {
    var isOpen by rememberSaveable(stop.key) { mutableStateOf(false) }
    val web = rememberOpenSchoolPage()
    val lessonId = stop.lessonId
    val canOpen = stop.state == FoundStop.State.READY
    val isPractice = lessonId == null
    Column {
        ListRow(
            headline = { Text(stop.title) },
            onClick =
                when {
                    !canOpen -> null
                    lessonId != null -> ({ web(asked.lessonPath(lessonId, classSubjectId)) })
                    else -> ({ isOpen = !isOpen })
                },
            expanded = if (canOpen && isPractice) isOpen else null,
            leading = { StopPicture(stop.shown(), 52.dp) },
            supporting = { Text(stop.line()) },
            trailing = {
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                    if (canOpen && !isPractice) OutsideMark()
                    action?.invoke()
                }
            },
        )
        if (isOpen && canOpen && isPractice) Questions(classSubjectId, stop.itemIds, paths)
    }
}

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

/** What a practice asks, read only once somebody wants to see it. */
@Composable
private fun Questions(
    classSubjectId: String,
    itemIds: List<String>,
    paths: PathsStore,
) {
    val read = remember(classSubjectId, itemIds) { paths.questions(classSubjectId, itemIds) }
    val state by read.collectShown()
    val scope = rememberCoroutineScope()
    Column(Modifier.padding(start = LIST_ITEM_INSET, end = LIST_ITEM_INSET, bottom = 12.dp)) {
        when (val shown = state) {
            is LoadState.Loaded -> {
                shown.value.forEachIndexed { index, question ->
                    if (index > 0) ListDivider()
                    AskedLine(index + 1, question)
                }
            }

            is LoadState.Failed -> {
                DidNotLoad(onRetry = { scope.launch { read.refresh() } })
            }

            else -> {
                PageLoading()
            }
        }
    }
}

@Composable
private fun AskedLine(
    number: Int,
    question: StopQuestion,
) = Row(Modifier.padding(vertical = 12.dp), Arrangement.spacedBy(12.dp)) {
    val quiet = MaterialTheme.colorScheme.onSurfaceVariant
    Text(
        formatNumber(number.toDouble(), currentLocale()),
        Modifier.widthIn(min = 20.dp).alignByBaseline().clearAndSetSemantics {},
        color = quiet,
        style = MaterialTheme.zoonkType.data,
    )
    Column(Modifier.weight(1f).alignByBaseline(), Arrangement.spacedBy(6.dp)) {
        ItemLine(question.text)
        for (option in question.options) ItemLine(option, style = MaterialTheme.typography.bodyMedium.copy(color = quiet))
    }
}

/** What could be added, under what's there. */
@Composable
internal fun MoreStops(rows: @Composable () -> Unit) =
    PageSection(stringResource(R.string.school_path_add_activity)) {
        Column(Modifier.fillMaxWidth().bleed(LIST_ITEM_INSET)) { rows() }
    }
