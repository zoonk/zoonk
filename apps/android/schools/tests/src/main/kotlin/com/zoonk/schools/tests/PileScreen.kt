package com.zoonk.schools.tests

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zoonk.android.feature.audio.SoundCue
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.Meter
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.android.ui.scaffold.pageMargin
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.schools.R
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.ui.SavedOnPhone
import com.zoonk.android.R as ZoonkR

private val PANEL = 360.dp

/** Room for whose test was read and how it went, so the camera's picture stays where it is from one sheet to the next. */
private val LEAST_PANEL = 208.dp

/**
 * A pile of tests through the phone, one after another with no tapping. It stops only for a mark it isn't sure of or a sheet with no
 * name. No picture is kept or sent but what a student wrote in words.
 */
@Composable
internal fun PileScreen(
    title: String,
    assignmentId: String,
    model: PileViewModel,
    app: SchoolsContainer,
    onClose: () -> Unit,
) {
    val book = model.book ?: return
    val read = remember(book) { book.count() }
    val isAllRead = read.count == read.of
    // Somebody is away on most test days, so the way on doesn't wait for the last one.
    val isMostRead = read.count > 0 && read.count * 2 >= read.of
    var hasCamera by rememberSaveable { mutableStateOf(true) }
    val asked = book.asked.firstOrNull()

    val view = LocalView.current
    val resolver = LocalContext.current.contentResolver
    val pickFiles =
        rememberLauncherForActivityResult(ActivityResultContracts.OpenMultipleDocuments()) { files ->
            if (files.isNotEmpty()) model.read(ScannedFiles(resolver, files))
        }
    VisitOf(model.visit)
    LaunchedEffect(app.sounds) { app.sounds.preload(listOf(SoundCue.Select)) }
    // The teacher looks at the pile and not at the phone, so it says it's ready for the next one.
    ActOn(model.justRead) { app.sounds.play(SoundCue.Select, view) }
    ActOn(model.noSheet) { app.snackbars.show(R.string.school_tests_file_nothing) }

    TaskScaffold(
        onClose = onClose,
        title = { Text(title) },
        bottomBar =
            if (!isMostRead || asked != null || model.isReadingFile) {
                null
            } else {
                {
                    TaskActionBar {
                        TaskActions { main -> Button(onClose, main) { Text(stringResource(R.string.school_attendance_done)) } }
                    }
                }
            },
    ) { bars ->
        BoxWithConstraints(Modifier.padding(bars).fillMaxSize()) {
            val isWide = maxWidth > maxHeight
            val camera: @Composable (Modifier) -> Unit = { modifier ->
                SheetsCamera(book, model, isPaused = asked != null || model.isReadingFile, onMissing = { hasCamera = false }, modifier)
            }
            val panel: @Composable (Modifier) -> Unit = { modifier ->
                Column(
                    modifier.verticalScroll(rememberScrollState()).padding(horizontal = pageMargin(), vertical = 20.dp).semantics {
                        liveRegion =
                            LiveRegionMode.Polite
                    },
                    Arrangement.spacedBy(20.dp),
                ) {
                    NowRead(book, asked, model, isWaiting = !isAllRead && !model.isReadingFile, read.unread)
                    if (asked == null) {
                        MissingPages(book, model.shown?.sheet)
                        Progress(
                            read,
                            onFile = { pickFiles.launch(arrayOf("application/pdf", "image/*")) }.takeUnless { isAllRead },
                            hasCamera,
                            isReading = model.isReadingFile,
                        )
                    }
                    IsOnPhone(app, assignmentId)
                }
            }
            when {
                isAllRead && asked == null -> {
                    panel(Modifier.fillMaxSize())
                }

                isWide -> {
                    Row {
                        camera(Modifier.weight(1f).fillMaxHeight())
                        panel(Modifier.width(PANEL).fillMaxHeight())
                    }
                }

                else -> {
                    Column {
                        camera(Modifier.weight(1f).fillMaxWidth())
                        // Large text never covers the camera whole.
                        panel(Modifier.fillMaxWidth().heightIn(min = LEAST_PANEL, max = this@BoxWithConstraints.maxHeight * 0.6f))
                    }
                }
            }
        }
    }
}

@Composable
private fun IsOnPhone(
    app: SchoolsContainer,
    assignmentId: String,
) {
    val isOnPhone by remember { app.tests.isWaiting(assignmentId) }.collectAsStateWithLifecycle(false)
    if (isOnPhone) SavedOnPhone()
}

/** Whose test isn't whole yet. A page left at the bottom of a bag is found now, or never. */
@Composable
private fun MissingPages(
    book: PileBook,
    /** The one just read says it by itself. */
    shownSheet: Int?,
) {
    val missing = remember(book, shownSheet) { book.listMissing().filter { it.sheet != shownSheet } }
    if (missing.isEmpty()) return
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        for (one in missing) {
            for (page in one.pages) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    MarkIcon(ZoonkR.drawable.ic_error, size = 16.dp, tint = MaterialTheme.zoonk.warning)
                    Text(stringResource(R.string.school_tests_missing, one.name.full, page), style = MaterialTheme.typography.bodyMedium)
                }
            }
        }
    }
}

/** How much of the pile is read, and the way in for a school's scanner. */
@Composable
private fun Progress(
    read: PileCount,
    onFile: (() -> Unit)?,
    hasCamera: Boolean,
    isReading: Boolean,
) {
    Row(horizontalArrangement = Arrangement.spacedBy(16.dp), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f), Arrangement.spacedBy(8.dp)) {
            Meter(read.count.toFloat() / read.of.coerceAtLeast(1))
            Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween) {
                val color = MaterialTheme.colorScheme.onSurfaceVariant
                Text(stringResource(R.string.school_tests_count, read.count), color = color, style = MaterialTheme.zoonkType.data)
                Text(read.of.toString(), color = color, style = MaterialTheme.zoonkType.data)
            }
        }
        val words = stringResource(R.string.school_tests_file)
        if (onFile != null && hasCamera) {
            IconButton(onFile, enabled = !isReading) { Icon(painterResource(ZoonkR.drawable.ic_description), contentDescription = words) }
        }
    }
    // With no camera here, it's the way to read them.
    if (onFile != null && !hasCamera) {
        OutlinedButton(onFile, enabled = !isReading, leadingIcon = { ButtonIcon(ZoonkR.drawable.ic_description) }) {
            Text(stringResource(R.string.school_tests_file))
        }
    }
}
