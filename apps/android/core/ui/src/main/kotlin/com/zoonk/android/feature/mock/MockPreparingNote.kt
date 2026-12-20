package com.zoonk.android.feature.mock

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zoonk.android.R
import com.zoonk.android.data.GenerationKind
import com.zoonk.android.data.GenerationRun
import com.zoonk.android.data.PhaseStatus
import com.zoonk.android.data.TrackVisibleWait
import com.zoonk.android.data.progress
import com.zoonk.android.feature.subscription.GateWords
import com.zoonk.android.ui.components.GenerationProgressBar
import com.zoonk.android.ui.components.WaitLine
import com.zoonk.android.ui.components.rememberGenerationProgress
import com.zoonk.android.ui.scaffold.barNoteAlignment
import com.zoonk.android.ui.scaffold.barNoteTextAlign
import kotlinx.coroutines.CoroutineScope

/**
 * Main's `MockPreparingNote`: a mock being prepared, over the buttons where Start goes. It follows
 * the run writing the learner's paper, its bar and about how long is left; with nothing writing it
 * (what was written fell short, or the run stopped), the daily preparation goes on with it, so the
 * note says to come back. [onWritten] reads the screen again, which then offers Start.
 */
@Composable
fun MockPreparingNote(
    title: String,
    goalId: String,
    surface: String,
    createWait: (CoroutineScope) -> MockPaperWait,
    onWritten: suspend () -> Unit,
) {
    val scope = rememberCoroutineScope()
    val wait = remember { createWait(scope) }
    val run by wait.run.collectAsStateWithLifecycle()
    val idle by wait.idle.collectAsStateWithLifecycle()
    val written by rememberUpdatedState(onWritten)

    DisposableEffect(wait) {
        wait.start()
        onDispose { wait.stop() }
    }

    LaunchedEffect(run.status) {
        if (run.status == GenerationRun.Status.Ready) written()
    }

    if (idle || run.status == GenerationRun.Status.Failed) {
        GateWords(title = title, line = stringResource(R.string.mock_preparing_line))
    } else {
        if (run.status == GenerationRun.Status.Following) TrackVisibleWait(surface, "mockPaper", goalId)
        MockWritingProgress(title, run)
    }
}

@Composable
fun MockWritingProgress(
    title: String,
    run: GenerationRun,
) {
    // On a wide bar the bar keeps a short note's width (main's `max-w-sm`) instead of crossing the page.
    val align = barNoteTextAlign()
    Column(
        Modifier.widthIn(max = 384.dp).fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(6.dp),
        horizontalAlignment = barNoteAlignment(),
    ) {
        Text(title, style = MaterialTheme.typography.titleSmall, textAlign = align)
        if (run.steps.isEmpty()) return@Column

        val kind = GenerationKind.MockPaper
        val share = rememberGenerationProgress(kind, run)
        val progress = kind.progress(run)
        val done = run.status == GenerationRun.Status.Ready
        val step = progress.phases.firstOrNull { it.status == PhaseStatus.Active }?.let { stringResource(it.phase.label) }

        GenerationProgressBar(kind, run, share)
        WaitLine(
            step = if (done) stringResource(R.string.mock_writing_done) else step,
            remainingSeconds = progress.phases.sumOf { it.phase.seconds } * (1 - share),
            working = !done,
        )
    }
}
