package com.zoonk.schools.classes.paths

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import com.zoonk.android.data.collectShown
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.android.ui.components.WholeWordsText
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatList
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.schools.R
import com.zoonk.schools.api.models.AddToPathInput
import com.zoonk.schools.api.models.AssignmentKind
import com.zoonk.schools.api.models.FoundStop
import com.zoonk.schools.api.models.PathStop
import com.zoonk.schools.api.models.SaidAnswer
import com.zoonk.schools.api.models.StudentPath
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.data.PathsAsked
import com.zoonk.schools.data.PathsStore
import com.zoonk.schools.data.SavedKey
import com.zoonk.schools.ui.DidNotLoad
import com.zoonk.schools.ui.OpenLine
import com.zoonk.schools.ui.rememberOpenSchoolPage
import com.zoonk.schools.ui.showPastDay
import kotlinx.coroutines.launch
import kotlinx.datetime.toJavaLocalDate
import java.time.LocalDate
import java.util.UUID

/** Takes activities out of a path a student is on, and adds to its end. */
internal class GivenPathViewModel(
    private val store: PathsStore,
    handle: SavedStateHandle,
) : ViewModel() {
    val visit = Visit()

    /** Why it stayed as it was, in a teacher's words. */
    val failed = visit.outcome<Int>()

    /** The activity on its way in or out. */
    var changing by mutableStateOf<String?>(null)
        private set

    private val tried = SavedKey(handle)

    fun takeOut(stop: PathStop) =
        change(stop.assignmentId) {
            when (val result = store.takeOut(stop.assignmentId)) {
                is MutationResult.Done -> if (result.value) null else R.string.school_path_opened_already
                is MutationResult.Failed -> result.words()
                MutationResult.Obsolete -> null
            }
        }

    /** At the end of [path]. The same one, sent again after a lost answer, is added once. */
    fun add(
        path: StudentPath,
        stop: FoundStop,
    ) = change(stop.key) {
        val added = AddToPathInput(assignmentId = UUID.fromString(path.stops.last().assignmentId), stop = stop.toGive())
        val result = store.add(added, tried.of(added))
        if (result is MutationResult.Done) tried.forget()
        (result as? MutationResult.Failed)?.words()
    }

    /** [send] answers with why it couldn't. */
    private fun change(
        key: String,
        send: suspend () -> Int?,
    ) {
        if (changing != null) return
        val started = visit.number
        changing = key
        viewModelScope.launch {
            send()?.let { failed.send(started, it) }
            changing = null
        }
    }
}

/** What it was made from: the work where they missed the most of it, with its questions when they have numbers. */
@Composable
private fun List<SaidAnswer>.words(today: LocalDate): String? {
    val most = groupBy { it.assignmentId }.values.maxByOrNull { it.size } ?: return null
    val first = most.first()
    val locale = currentLocale()
    val day = showPastDay(first.answeredOn.toJavaLocalDate(), today, locale)
    val numbers = most.mapNotNull { it.number }.sorted().map { it.toString() }
    return when {
        // A practice goes by the skill's own name, which the card already has.
        first.kind == AssignmentKind.LESSON || first.kind == AssignmentKind.PRACTICE -> {
            stringResource(R.string.school_path_work_day, stopKind(first.kind == AssignmentKind.PRACTICE), day)
        }

        first.kind == AssignmentKind.TEST && numbers.isNotEmpty() -> {
            pluralStringResource(R.plurals.school_path_missed_in, numbers.size, first.title, formatList(numbers, locale))
        }

        else -> {
            stringResource(R.string.school_path_work_day, first.title, day)
        }
    }
}

/** The path a student is on, with what it came from, and the one button that changes it. */
@Composable
internal fun GivenPath(
    path: StudentPath,
    today: LocalDate,
    onChange: () -> Unit,
    onWhy: () -> Unit,
) {
    val web = rememberOpenSchoolPage()
    val colors = MaterialTheme.colorScheme
    Column(
        Modifier
            .fillMaxWidth()
            .background(colors.tertiary.copy(alpha = 0.14f), RoundedCornerShape(ZoonkRadius.xxl))
            .padding(16.dp),
        Arrangement.spacedBy(12.dp),
    ) {
        FlowRow(
            Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalArrangement = Arrangement.spacedBy(8.dp),
            itemVerticalAlignment = Alignment.CenterVertically,
        ) {
            WholeWordsText(
                path.goal.name,
                MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold),
                Modifier.padding(end = 12.dp).semantics { heading() },
            )
            if (path.mayChange) {
                OutlinedButton(
                    onChange,
                    colors = ButtonDefaults.outlinedButtonColors(containerColor = colors.surface, contentColor = colors.onSurface),
                ) { Text(stringResource(R.string.school_path_change)) }
            }
        }
        StopChain(path.stops.map { it.shown() }) { web("given/${it.key}") }
        path.why.words(today)?.let { OpenLine(it, onClick = onWhy) }
    }
}

/** Changes [path]. [skillId] is what somebody came to add, when it isn't what the path is for. */
@Composable
internal fun GivenPathSheet(
    path: StudentPath,
    classId: String,
    personId: String,
    app: SchoolsContainer,
    skillId: String = path.goal.id,
    onClose: () -> Unit,
) {
    val model = viewModel { GivenPathViewModel(app.paths, createSavedStateHandle()) }
    VisitOf(model.visit)
    ActOn(model.failed) { app.snackbars.show(it) }

    TitledSheet(path.goal.name, onDismiss = onClose) {
        Column(Modifier.bleed(LIST_ITEM_INSET)) {
            for (stop in path.stops) {
                ListRow(
                    headline = { Text(stop.title) },
                    leading = { StopPicture(stop.shown(), 52.dp) },
                    supporting = {
                        Text(
                            if (stop.isDone) {
                                stringResource(R.string.school_attendance_done)
                            } else {
                                stopKind(stop.kind == PathStop.Kind.PRACTICE)
                            },
                        )
                    },
                    trailing =
                        if (stop.isOpened) {
                            null
                        } else {
                            {
                                StopButton(StopAction.TakeOut, stop.title, busy = model.changing == stop.assignmentId) {
                                    model.takeOut(stop)
                                }
                            }
                        },
                )
            }
        }
        if (path.stops.size < MOST_STOPS) {
            Additions(path, PathsAsked(classId, path.classSubjectId, listOf(personId), skillId), model, app.paths)
        }
    }
}

/** The same lesson, or a practice they still have to do, isn't offered again. */
internal fun List<PathStop>.has(stop: FoundStop): Boolean =
    any {
        if (stop.kind == FoundStop.Kind.LESSON) {
            it.lessonId == stop.lessonId
        } else {
            it.kind == PathStop.Kind.PRACTICE && it.skillId == stop.skillId && !it.isDone
        }
    }

/** What could go on a path: what a skill needs, for this student. */
@Composable
private fun Additions(
    path: StudentPath,
    asked: PathsAsked,
    model: GivenPathViewModel,
    paths: PathsStore,
) {
    val read = remember(asked) { paths.toGive(asked) }
    val state by read.collectShown()
    val scope = rememberCoroutineScope()
    when (val found = state) {
        is LoadState.Loaded -> {
            val more =
                found.value.rows
                    .flatMap { it.stops + it.more }
                    .filter { it.state == FoundStop.State.READY && !path.stops.has(it) }
            if (more.isNotEmpty()) {
                MoreStops {
                    for (stop in more) {
                        StopRow(stop, asked, path.classSubjectId, paths, action = {
                            StopButton(StopAction.Add, stop.title, busy = model.changing == stop.key) { model.add(path, stop) }
                        })
                    }
                }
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
