package com.zoonk.schools.classes.paths

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.repeatOnLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRowChevron
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.WholeWordsText
import com.zoonk.android.ui.components.taskOption
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatList
import com.zoonk.schools.R
import com.zoonk.schools.api.models.FoundStop
import com.zoonk.schools.api.models.PathRow
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.data.PathsAsked
import com.zoonk.schools.navigation.ClassDestination
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.ui.CoverGround
import com.zoonk.schools.ui.DayRows
import com.zoonk.schools.ui.DidNotLoad
import com.zoonk.schools.ui.FaceStack
import com.zoonk.schools.ui.PageColumn
import com.zoonk.schools.ui.PictureKind
import com.zoonk.schools.ui.ResourcePage
import com.zoonk.schools.ui.SchoolCover
import com.zoonk.schools.ui.SchoolPerson
import com.zoonk.schools.ui.ThingHead
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable
import kotlin.time.Duration.Companion.seconds

@Serializable
internal data class PathsPage(
    val asked: PathsAsked,
) : ClassDestination

private const val MOST_FACES = 6

/** As often as the website looks. */
private val LOOK_AGAIN = 30.seconds

/** The paths about to be given: who does what, each a press from being changed, and one button for all of them. */
@Composable
internal fun PathsScreen(
    page: PathsPage,
    app: SchoolsContainer,
    navigator: SchoolNavigator,
) {
    val model = viewModel { PathsViewModel(page.asked, app.paths, createSavedStateHandle()) }
    val scope = rememberCoroutineScope()
    val state by model.proposed.collectShown()
    val read = state.value
    val swaps = model.swaps().associateWith { asked -> key(asked) { remember { app.paths.toGive(asked) }.collectShown().value } }
    val rows = read?.rows?.takeIf { swaps.values.all { it is LoadState.Loaded } }?.edited(model.edits) { swaps[it]?.value?.rows.orEmpty() }
    val isMaking = rows.orEmpty().any { row -> row.stops.any { it.state == FoundStop.State.MAKING } }
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    var openId by rememberSaveable { mutableStateOf<String?>(null) }

    VisitOf(model.visit)
    ActOn(model.failed) { app.snackbars.show(it) }
    ActOn(model.given) {
        if (it.students == 0) {
            app.snackbars.show(R.string.school_path_had)
        } else {
            app.snackbars.show(R.plurals.school_path_given, it.students)
        }
        if (it.isAll) navigator.back()
    }
    LaunchedEffect(isMaking) {
        if (!isMaking) return@LaunchedEffect
        lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
            while (true) {
                delay(LOOK_AGAIN)
                model.look()
            }
        }
    }

    val title = stringResource(R.string.school_paths)
    ResourcePage(
        title,
        model.proposed,
        state,
        onBack = { navigator.back() },
        bottomBar = rows?.let { giveBar(it, needsPlan = read.needsPlan, isMaking, model) },
    ) {
        PageColumn(gap = 16.dp) {
            ThingHead(title)
            when {
                rows == null && swaps.values.any { it is LoadState.Failed } -> {
                    DidNotLoad(onRetry = { scope.launch { model.look() } })
                }

                rows == null -> {
                    PageLoading()
                }

                rows.isEmpty() -> {
                    SchoolCover(stringResource(R.string.school_path_nobody_needs), PictureKind.Nothing, ground = CoverGround.Calm)
                }

                else -> {
                    DayRows(rows) { row -> key(row.id) { PathRowButton(row) { openId = row.id } } }
                }
            }
        }
    }
    rows?.find { it.id == openId }?.let { row ->
        EditPathSheet(row, page.asked, model, app.paths, onClose = { openId = null })
    }
}

/** Students who would do the same things, and what they'd do. A press opens it to change. */
@Composable
private fun PathRowButton(
    row: PathRow,
    onOpen: () -> Unit,
) {
    val locale = currentLocale()
    val who = formatList(row.students.map { it.name.full }, locale)
    Column(
        Modifier
            .fillMaxWidth()
            .clickable(
                onClickLabel = stringResource(R.string.school_path_change_goal, row.goal.name),
                role = Role.Button,
                onClick = onOpen,
            ).padding(horizontal = LIST_ITEM_INSET, vertical = 20.dp),
        Arrangement.spacedBy(10.dp),
    ) {
        Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
            Row(Modifier.semantics { contentDescription = who }) {
                FaceStack(row.students.map { SchoolPerson(it.personId, it.name.full) }, 36.dp, MOST_FACES, countsRest = true)
            }
            ListRowChevron()
        }
        WholeWordsText(row.goal.name, MaterialTheme.typography.titleSmall)
        StopChain(row.stops.map { it.shown() })
    }
}

/** One button: what's missing first, with what's ready over it, and then giving all of them. Null with nothing to press or say. */
private fun giveBar(
    rows: List<PathRow>,
    /** What nobody wrote waits until the school picks a plan. */
    needsPlan: Boolean,
    isMaking: Boolean,
    model: PathsViewModel,
): (@Composable ColumnScope.() -> Unit)? {
    val ready = rows.filter { it.isReady }
    val missing = if (needsPlan) 0 else rows.listMissing().sumOf { it.itemIds.size + it.skillIds.size }
    if (rows.isEmpty() || (ready.isEmpty() && missing == 0 && !needsPlan && !isMaking)) return null
    return {
        TaskActionBar {
            val note =
                when {
                    needsPlan -> R.string.school_path_waits_for_plan
                    missing == 0 && isMaking -> R.string.school_path_minutes
                    else -> null
                }
            note?.let {
                Text(
                    stringResource(it),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodyMedium,
                )
            }
            if (missing > 0) {
                TaskActions { main ->
                    if (ready.isNotEmpty()) {
                        OutlinedButton({ model.give(rows) }, Modifier.taskOption(), busy = model.isGiving) {
                            Text(pluralStringResource(R.plurals.school_path_give_ready, ready.size, ready.size))
                        }
                    }
                    Button({ model.make(rows) }, main, busy = model.isAsking) {
                        Text(pluralStringResource(R.plurals.school_path_make, missing, missing))
                    }
                }
            } else if (ready.isNotEmpty()) {
                val students = ready.flatMap { it.students }.distinctBy { it.enrollmentId }.size
                TaskActions { main ->
                    Button({ model.give(rows) }, main, busy = model.isGiving) {
                        Text(pluralStringResource(R.plurals.school_path_give, students, students))
                    }
                }
            }
        }
    }
}
