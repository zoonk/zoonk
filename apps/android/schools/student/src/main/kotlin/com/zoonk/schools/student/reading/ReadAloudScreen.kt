package com.zoonk.schools.student.reading

import android.Manifest
import android.app.Activity
import android.content.Context
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts.RequestPermission
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.keepScreenOn
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LifecycleStartEffect
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.audio.LevelTrack
import com.zoonk.android.feature.player.LessonTitle
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.Meter
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.centeredTaskColumn
import com.zoonk.android.ui.components.isWideBar
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.android.ui.scaffold.rememberBarScrollState
import com.zoonk.schools.R
import com.zoonk.schools.api.models.SeeReadAloudOutput
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.navigation.ReadAloudPage
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.student.study.NotRead
import com.zoonk.schools.student.study.StudyMenu
import com.zoonk.schools.student.study.ToToday
import kotlinx.coroutines.delay
import com.zoonk.android.R as ZoonkR

/** A text a teacher gave to read aloud: read, then how it went. */
@Composable
internal fun ReadAloudScreen(
    page: ReadAloudPage,
    app: SchoolsContainer,
    navigator: SchoolNavigator,
) {
    val context = LocalContext.current
    val model = viewModel { ReadAloudViewModel(page.assignmentId, app.readings, PhoneMicrophone(context.applicationContext)) }
    val state by model.text.collectShown()
    val task = state.value
    val close: () -> Unit = { navigator.back() }
    LifecycleStartEffect(model) { onStopOrDispose { if (!context.isTurning()) model.leave() } }
    if (task == null) return NotRead(state, model.text, navigator, close)

    val canListen = task.canListen && task.isYearOpen && context.packageManager.hasSystemFeature(PackageManager.FEATURE_MICROPHONE)
    val before = task.result?.takeIf { task.isDone && !model.isAgain && !model.isBusy }
    val hardWords = model.result?.hardWords ?: before?.hardWords
    if (hardWords != null) {
        val pace = if (model.result != null) model.result?.pace else before?.pace
        ReadingEnd(task, hardWords, pace, navigator, close, onAgain = model::readAgain.takeIf { canListen })
    } else {
        Reading(task, model, canListen, navigator, close)
    }
}

private fun Context.isTurning() = (this as? Activity)?.isChangingConfigurations == true

@Composable
private fun Reading(
    task: SeeReadAloudOutput,
    model: ReadAloudViewModel,
    canListen: Boolean,
    navigator: SchoolNavigator,
    onClose: () -> Unit,
) {
    val paragraphs = remember(task.text) { readParagraphs(task.text) }
    val words = remember(paragraphs) { paragraphs.sumOf { it.size } }
    val isReading = model.step == ReadingStep.Reading || model.step == ReadingStep.Ending
    val scroll = rememberBarScrollState()
    TaskScaffold(
        onClose = onClose,
        title = { LessonTitle(task.title) },
        actions = { StudyMenu(navigator) },
        bottomBar = { TaskActionBar { if (canListen) ReadingActions(model, words) else ReadToTeacher(onClose) } },
        note = troubleOf(model.step)?.let { { Trouble(it) } },
    ) { bars ->
        Column(Modifier.padding(bars).then(if (model.isBusy) Modifier.keepScreenOn() else Modifier)) {
            // Its room is there from the start, so the text never moves when reading begins.
            Box(Modifier.centeredTaskColumn().height(16.dp), Alignment.Center) {
                val label = stringResource(R.string.school_read_so_far)
                if (isReading) Meter(model.at.toFloat() / words.coerceAtLeast(1), height = 4.dp, contentDescription = label)
            }
            Column(Modifier.verticalScroll(scroll).centeredTaskColumn().padding(vertical = 16.dp), Arrangement.spacedBy(24.dp)) {
                TextToRead(paragraphs, at = model.at.takeIf { isReading }, scroll = scroll)
                task.author?.let {
                    Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
                }
            }
        }
    }
}

/** What went wrong, in words a child can act on. Null while all is well. */
private fun troubleOf(step: ReadingStep): Int? =
    when (step) {
        ReadingStep.Blocked -> R.string.school_microphone_off
        ReadingStep.Enough -> R.string.school_read_enough
        ReadingStep.Failed -> R.string.school_read_failed
        else -> null
    }

@Composable
private fun Trouble(words: Int) {
    Text(
        stringResource(words),
        Modifier.semantics { liveRegion = LiveRegionMode.Assertive },
        style = MaterialTheme.typography.titleSmall,
    )
}

/** Only for reading to a person: the school or the family said no, or this device can't listen. */
@Composable
private fun ReadToTeacher(onClose: () -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(stringResource(R.string.school_read_to_teacher), style = MaterialTheme.typography.titleMedium)
        TaskActions { main -> ToToday(onClose, main) }
    }
}

/** Starts, shows it's being heard, and ends. */
@Composable
private fun ReadingActions(
    model: ReadAloudViewModel,
    words: Int,
) {
    val context = LocalContext.current
    val permission =
        rememberLauncherForActivityResult(RequestPermission()) { isAllowed -> if (isAllowed) model.start(words) else model.block() }
    val start = {
        val isAllowed = ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
        if (isAllowed) model.start(words) else permission.launch(Manifest.permission.RECORD_AUDIO)
    }
    val isReading = model.step == ReadingStep.Reading || model.step == ReadingStep.Ending
    when {
        !isReading -> {
            TaskActions { main ->
                Button(
                    onClick = start,
                    modifier = main,
                    enabled = model.step != ReadingStep.Enough,
                    busy = model.step == ReadingStep.Acquiring,
                    leadingIcon = { ButtonIcon(ZoonkR.drawable.ic_mic) },
                ) { Text(stringResource(R.string.school_read_aloud)) }
            }
        }

        isWideBar() -> {
            Row(horizontalArrangement = Arrangement.spacedBy(24.dp), verticalAlignment = Alignment.CenterVertically) {
                HeardNow(model, Modifier.weight(1f))
                DoneReading(model)
            }
        }

        else -> {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                HeardNow(model)
                TaskActions { main -> DoneReading(model, main) }
            }
        }
    }
}

@Composable
private fun DoneReading(
    model: ReadAloudViewModel,
    modifier: Modifier = Modifier,
) {
    Button(
        onClick = model::stop,
        modifier = modifier,
        busy = model.step == ReadingStep.Ending,
        leadingIcon = { ButtonIcon(ZoonkR.drawable.ic_stop_filled) },
    ) { Text(stringResource(R.string.school_read_done)) }
}

private const val LEVELS_KEPT = 128

@Composable
private fun HeardNow(
    model: ReadAloudViewModel,
    modifier: Modifier = Modifier,
) {
    val levels by produceState(emptyList<Float>(), model) {
        while (true) {
            value = (value + model.level).takeLast(LEVELS_KEPT)
            delay(60)
        }
    }
    LevelTrack(MaterialTheme.colorScheme.onSurface, { levels }, modifier.fillMaxWidth())
}
