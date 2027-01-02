package com.zoonk.schools.classes.paths

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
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
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.ColorMatrix
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleStartEffect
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
import com.zoonk.schools.R
import com.zoonk.schools.api.models.FoundStop
import com.zoonk.schools.api.models.PathRow
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.classes.nameStudents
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

/** As the cover that opens this page names them. */
private const val MOST_NAMED = 3

/** As often as the website looks. */
private val LOOK_AGAIN = 30.seconds

/** The paths about to be given: who does what, each a press from being changed, and one button for all of them. */
@Composable
internal fun PathsScreen(
    page: PathsPage,
    app: SchoolsContainer,
    navigator: SchoolNavigator,
) {
    val model =
        viewModel {
            val draft = app.sessions.current?.let { app.drafts.open(it, "paths.${page.asked}", PathChanges.serializer()) }
            PathsViewModel(page.asked, app.paths, draft, createSavedStateHandle())
        }
    val scope = rememberCoroutineScope()
    val state by model.proposed.collectShown()
    val read = state.value
    val changes = model.changes
    val picked =
        changes?.picked.orEmpty().associateWith { asked -> key(asked) { remember { app.paths.toGive(asked) }.collectShown().value } }
    val rows =
        if (read == null || changes == null || picked.values.any { it !is LoadState.Loaded }) {
            null
        } else {
            read.rows.with(changes) { picked[it]?.value?.rows.orEmpty() }
        }
    val isMaking = rows.orEmpty().any { (row) -> row.stops.any { it.state == FoundStop.State.MAKING } }
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    // By one of its students, whoever else comes to share the row.
    var openKey by rememberSaveable { mutableStateOf<String?>(null) }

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
    LifecycleStartEffect(model) { onStopOrDispose { model.flush() } }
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
        bottomBar = rows?.let { giveBar(it.going(), needsPlan = read?.needsPlan == true, isMaking, model) },
    ) {
        PageColumn(gap = 16.dp) {
            ThingHead(title)
            when {
                rows == null && picked.values.any { it is LoadState.Failed } -> {
                    DidNotLoad(onRetry = { scope.launch { model.look() } })
                }

                rows == null -> {
                    PageLoading()
                }

                rows.isEmpty() -> {
                    SchoolCover(stringResource(R.string.school_path_nobody_needs), PictureKind.Nothing, ground = CoverGround.Calm)
                }

                else -> {
                    DayRows(rows) { shown ->
                        val row = shown.row
                        key(row.id) { PathListRow(shown, onOpen = { openKey = row.id }, onPutBack = { model.putBack(row) }) }
                    }
                }
            }
        }
    }
    rows?.going()?.find { openKey in it.studentKeys }?.let { row ->
        EditPathSheet(row, page.asked, model, app, onClose = { openKey = null }, onOwn = { openKey = row.studentKey(it) })
    }
}

/**
 * Students who would do the same things, and what they'd do. A press opens it to change. Whoever is left out keeps their place,
 * faint, with the button that puts them back.
 */
@Composable
private fun PathListRow(
    shown: ShownPath,
    onOpen: () -> Unit,
    onPutBack: () -> Unit,
) {
    val (row, isLeftOut) = shown
    val colors = MaterialTheme.colorScheme
    val short = row.students.map { it.name.short }
    val names = nameStudents(short)
    val ink = if (isLeftOut) colors.onSurfaceVariant else colors.onSurface
    val faint = if (isLeftOut) Modifier.faint() else Modifier
    Column(
        Modifier
            .fillMaxWidth()
            .then(
                if (isLeftOut) {
                    Modifier
                } else {
                    Modifier.clickable(
                        onClickLabel = stringResource(R.string.school_path_change_goal, row.goal.name, names),
                        role = Role.Button,
                        onClick = onOpen,
                    )
                },
            ).padding(horizontal = LIST_ITEM_INSET, vertical = 20.dp),
        Arrangement.spacedBy(12.dp),
    ) {
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
            // Their names are beside them.
            Box(
                faint.clearAndSetSemantics {},
            ) { FaceStack(row.students.map { SchoolPerson(it.personId, it.name.full) }, 36.dp, MOST_NAMED) }
            Text(nameStudents(short, MOST_NAMED), Modifier.weight(1f), ink, style = MaterialTheme.typography.bodyMedium)
            if (isLeftOut) {
                val undo = stringResource(R.string.school_path_undo)
                OutlinedButton(onPutBack, Modifier.semantics { contentDescription = "$undo, $names" }) { Text(undo) }
            } else {
                ListRowChevron()
            }
        }
        WholeWordsText(row.goal.name, MaterialTheme.typography.titleSmall, color = ink)
        Box(faint) { StopChain(row.stops.map { it.shown() }) }
    }
}

/** What isn't going to be given, still there to be put back. */
private fun Modifier.faint() =
    graphicsLayer {
        alpha = 0.4f
        colorFilter = ColorFilter.colorMatrix(ColorMatrix().apply { setToSaturation(0f) })
    }

/** One button for [rows], nobody left out among them: what's missing first, with what's ready over it, and then giving all of them. Null with nothing to press or say. */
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
    val students = ready.countStudents()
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
                            Text(pluralStringResource(R.plurals.school_path_give_ready, students, students), textAlign = TextAlign.Center)
                        }
                    }
                    Button({ model.make(rows) }, main, busy = model.isAsking) {
                        Text(pluralStringResource(R.plurals.school_path_make, missing, missing), textAlign = TextAlign.Center)
                    }
                }
            } else if (ready.isNotEmpty()) {
                TaskActions { main ->
                    Button({ model.give(rows) }, main, busy = model.isGiving) {
                        Text(pluralStringResource(R.plurals.school_path_give, students, students), textAlign = TextAlign.Center)
                    }
                }
            }
        }
    }
}
