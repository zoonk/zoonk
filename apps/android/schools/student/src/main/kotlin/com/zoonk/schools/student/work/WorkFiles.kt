package com.zoonk.schools.student.work

import android.os.SystemClock
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.rememberTransformableState
import androidx.compose.foundation.gestures.transformable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.input.then
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.keepScreenOn
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.coerceIn
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import coil3.ImageLoader
import coil3.compose.AsyncImage
import coil3.request.ImageRequest
import com.zoonk.android.feature.audio.RecordingPlayer
import com.zoonk.android.feature.audio.SpeechState
import com.zoonk.android.feature.audio.SpokenText
import com.zoonk.android.feature.audio.VoiceRecorder
import com.zoonk.android.feature.audio.rememberRecordTap
import com.zoonk.android.feature.audio.speechActionLabel
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.LocalPrivatePictures
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.format.formatClock
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.schools.R
import com.zoonk.schools.api.models.SeeHandInOutput
import com.zoonk.schools.api.models.WorkFile
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.files.AddFile
import com.zoonk.schools.files.FilePicker
import com.zoonk.schools.files.rememberFilePicker
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import com.zoonk.android.R as ZoonkR

/** A tile is a page of paper. */
private const val PAPER = 3f / 4
private val GAP = 12.dp
private val TILE = RoundedCornerShape(16.dp)
private val THREE_ACROSS = 600.dp

/** What's in so far, each opening at full size, then one tile for each way the teacher asked for. */
@Composable
internal fun WorkFiles(
    task: SeeHandInOutput,
    model: HandInViewModel,
    app: SchoolsContainer,
) {
    val picker = rememberFilePicker(model::add)
    val accepts = task.accepts
    val canAdd = model.isOpen && accepts.any { it != SeeHandInOutput.Accepts.TEXT }
    if (canAdd && task.readFor != null && task.files.isEmpty() && model.unsent.isEmpty()) {
        // For a text a photo is the other way to write it, so it stays small until there is one.
        AddPage(model.uploading > 0, picker)
        return
    }
    if (task.files.isEmpty() && !canAdd) return
    val workId = task.workId?.toString()

    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val across = if (maxWidth < THREE_ACROSS) 2 else 3
        val tile = Modifier.width((maxWidth - GAP * (across - 1)) / across).aspectRatio(PAPER).clip(TILE)
        FlowRow(
            horizontalArrangement = Arrangement.spacedBy(GAP),
            verticalArrangement = Arrangement.spacedBy(GAP),
            maxItemsInEachRow = across,
        ) {
            if (workId != null) {
                task.files.forEachIndexed { index, file ->
                    key(file.name) {
                        HandedInFile(
                            file,
                            index + 1,
                            app.ownWork.fileUrl(workId, file.name),
                            app,
                            tile,
                            model::remove.takeIf { model.isOpen },
                        )
                    }
                }
            }
            if (canAdd) {
                model.unsent.forEach { one -> key(one.id) { NotSentFile(one, model, tile) } }
                repeat(
                    model.uploading,
                ) { Box(tile.muted(), Alignment.Center) { CircularProgressIndicator(Modifier.size(24.dp), strokeWidth = 2.dp) } }
                AddTiles(accepts, picker, model, tile)
            }
        }
    }
}

@Composable
private fun Modifier.muted() = background(MaterialTheme.colorScheme.surfaceContainerHigh)

/** For whoever wrote on paper: a photo of the page. */
@Composable
private fun AddPage(
    isBusy: Boolean,
    picker: FilePicker,
) {
    AddFile(picker) { open ->
        OutlinedButton(onClick = open, busy = isBusy, leadingIcon = { ButtonIcon(ZoonkR.drawable.ic_photo_camera) }) {
            Text(stringResource(R.string.school_work_photo_of_page))
        }
    }
}

@Composable
private fun AddTiles(
    accepts: List<SeeHandInOutput.Accepts>,
    picker: FilePicker,
    model: HandInViewModel,
    modifier: Modifier,
) {
    if (SeeHandInOutput.Accepts.PHOTO in accepts) {
        AddFile(picker) { open -> AddTile(ZoonkR.drawable.ic_photo_camera, R.string.school_work_add_photo, modifier, open) }
    }
    if (SeeHandInOutput.Accepts.VOICE in accepts) RecordTile(model, modifier)
    if (SeeHandInOutput.Accepts.FILE in accepts) {
        AddFile(
            picker,
            takesFiles = true,
        ) { open -> AddTile(ZoonkR.drawable.ic_attach_file, R.string.school_work_add_file, modifier, open) }
    }
}

@Composable
private fun AddTile(
    icon: Int,
    label: Int,
    modifier: Modifier,
    onClick: () -> Unit,
) {
    val words = stringResource(label)
    Box(modifier.dashed().clickable(role = Role.Button, onClick = onClick).semantics { contentDescription = words }, Alignment.Center) {
        MarkIcon(icon, tint = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

@Composable
private fun Modifier.dashed(): Modifier {
    val color = MaterialTheme.colorScheme.outline
    return drawBehind {
        val line = Stroke(1.dp.toPx(), pathEffect = PathEffect.dashPathEffect(floatArrayOf(4.dp.toPx(), 4.dp.toPx())))
        drawRoundRect(color, cornerRadius = CornerRadius(16.dp.toPx()), style = line)
    }
}

@Composable
private fun RecordTile(
    model: HandInViewModel,
    modifier: Modifier,
) {
    val status by model.recorder.state.collectAsStateWithLifecycle()
    val startedAt = (status as? VoiceRecorder.Status.Recording)?.startedAt
    val record =
        rememberRecordTap(
            model.recorder,
            onRefused = { model.isMicrophoneOff = true },
            record = model::record,
            onAllowed = { model.isMicrophoneOff = false },
        )
    val words = stringResource(if (startedAt == null) R.string.school_work_record else R.string.school_work_stop)
    val border =
        if (startedAt ==
            null
        ) {
            Modifier.dashed()
        } else {
            Modifier.border(1.dp, MaterialTheme.colorScheme.onSurface, TILE).keepScreenOn()
        }
    Column(
        modifier
            .then(border)
            .clickable(role = Role.Button) { if (startedAt == null) record() else model.recorder.stop() }
            .semantics { contentDescription = words },
        Arrangement.spacedBy(8.dp, Alignment.CenterVertically),
        Alignment.CenterHorizontally,
    ) {
        when {
            startedAt != null -> {
                MarkIcon(ZoonkR.drawable.ic_stop_filled)
                VoiceClock(startedAt)
            }

            status == VoiceRecorder.Status.Acquiring -> {
                CircularProgressIndicator(Modifier.size(24.dp), strokeWidth = 2.dp)
            }

            else -> {
                MarkIcon(ZoonkR.drawable.ic_mic, tint = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
        if (model.isMicrophoneOff) {
            Text(
                stringResource(R.string.school_microphone_off),
                Modifier.padding(horizontal = 12.dp).semantics { liveRegion = LiveRegionMode.Polite },
                textAlign = TextAlign.Center,
                style = MaterialTheme.typography.bodyMedium,
            )
        }
    }
}

@Composable
private fun VoiceClock(startedAt: Long) {
    val elapsed by produceState(0L, startedAt) {
        while (true) {
            value = SystemClock.elapsedRealtime() - startedAt
            delay(200)
        }
    }
    Text(formatClock(elapsed), style = MaterialTheme.typography.bodyMedium.withTabularFigures())
}

@Composable
private fun nameOf(
    kind: WorkFile.Kind,
    number: Int,
) = stringResource(
    when (kind) {
        WorkFile.Kind.PHOTO -> R.string.school_work_photo
        WorkFile.Kind.VOICE -> R.string.school_work_recording
        else -> R.string.school_work_file
    },
    number,
)

@Composable
private fun HandedInFile(
    file: WorkFile,
    number: Int,
    url: String,
    app: SchoolsContainer,
    modifier: Modifier,
    onRemove: ((String) -> Unit)?,
) {
    val label = nameOf(file.kind, number)
    Box(modifier.muted(), Alignment.Center) {
        when (file.kind) {
            WorkFile.Kind.PHOTO -> PhotoTile(url, label)
            WorkFile.Kind.VOICE -> VoiceTile(url, label, app)
            else -> DocumentTile(url, label, app)
        }
        if (onRemove != null) RemoveTile(label, Modifier.align(Alignment.TopEnd)) { onRemove(file.name) }
    }
}

@Composable
private fun PhotoTile(
    url: String,
    label: String,
) {
    val pictures = LocalPrivatePictures.current ?: return
    val context = LocalContext.current
    var isOpen by rememberSaveable { mutableStateOf(false) }
    val request = remember(url, pictures.session) { pictures.images.request(context, url, pictures.session) }
    AsyncImage(
        request,
        imageLoader = pictures.images.loader,
        contentDescription = label,
        modifier = Modifier.fillMaxSize().clickable(role = Role.Button) { isOpen = true },
        contentScale = ContentScale.Crop,
    )
    if (isOpen) WholePicture(request, label, pictures.images.loader, onClose = { isOpen = false })
}

/** As large as the screen, and closer with two fingers. */
@Composable
private fun WholePicture(
    request: ImageRequest,
    label: String,
    loader: ImageLoader,
    onClose: () -> Unit,
) {
    var scale by remember { mutableFloatStateOf(1f) }
    var offset by remember { mutableStateOf(Offset.Zero) }
    val moved =
        rememberTransformableState { _, zoom, pan, _ ->
            scale = (scale * zoom).coerceIn(1f, 5f)
            offset = if (scale == 1f) Offset.Zero else offset + pan
        }
    Dialog(onDismissRequest = onClose, properties = DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false)) {
        Box(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background).transformable(moved)) {
            AsyncImage(
                request,
                imageLoader = loader,
                contentDescription = label,
                modifier =
                    Modifier.fillMaxSize().graphicsLayer {
                        scaleX = scale
                        scaleY = scale
                        translationX = offset.x
                        translationY = offset.y
                    },
                contentScale = ContentScale.Fit,
            )
            IconButton(onClick = onClose, modifier = Modifier.safeDrawingPadding().padding(4.dp)) {
                Icon(painterResource(ZoonkR.drawable.ic_close), stringResource(ZoonkR.string.player_close_return))
            }
        }
    }
}

@Composable
private fun VoiceTile(
    url: String,
    label: String,
    app: SchoolsContainer,
) {
    val speech = app.speech
    val owner = remember(url) { Any() }
    DisposableEffect(owner) { onDispose { speech.stop(owner) } }
    val playback by speech.playback.collectAsStateWithLifecycle()
    val state = playback?.takeIf { it.owner == owner }?.state ?: SpeechState.Idle
    val play = {
        if (state ==
            SpeechState.Playing
        ) {
            speech.stop(owner)
        } else {
            speech.speak(owner, language = "", segments = listOf(SpokenText(text = null, recording = url)))
        }
    }
    Box(Modifier.padding(12.dp)) { RecordingPlayer(state, lengthMs = null, label = speechActionLabel(state, label), onClick = play) }
}

@Composable
private fun DocumentTile(
    url: String,
    label: String,
    app: SchoolsContainer,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var isOpening by remember { mutableStateOf(false) }
    val open: () -> Unit = {
        isOpening = true
        scope.launch {
            if (!app.openedFiles.open(context, url)) app.snackbars.show(R.string.school_file_not_opened)
            isOpening = false
        }
    }
    Box(
        Modifier.fillMaxSize().clickable(enabled = !isOpening, role = Role.Button, onClick = open).semantics { contentDescription = label },
        Alignment.Center,
    ) {
        if (isOpening) {
            CircularProgressIndicator(Modifier.size(24.dp), strokeWidth = 2.dp)
        } else {
            MarkIcon(ZoonkR.drawable.ic_description, tint = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

/** Still on the phone: it can go again, or be let go. */
@Composable
private fun NotSentFile(
    one: UnsentFile,
    model: HandInViewModel,
    modifier: Modifier,
) {
    val name = one.file.name
    Box(modifier.muted(), Alignment.Center) {
        if (one.file.type.startsWith("image/")) {
            AsyncImage(one.file.bytes, contentDescription = name, modifier = Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
        } else {
            Text(
                name,
                Modifier.padding(horizontal = 12.dp),
                overflow = TextOverflow.Ellipsis,
                maxLines = 2,
                style = MaterialTheme.typography.bodyMedium,
            )
        }
        Button(onClick = { model.retry(one) }, modifier = Modifier.align(Alignment.BottomCenter).padding(12.dp), size = ButtonSize.Small) {
            Text(stringResource(ZoonkR.string.player_try_again))
        }
        RemoveTile(name, Modifier.align(Alignment.TopEnd)) { model.discard(one) }
    }
}

@Composable
private fun RemoveTile(
    name: String,
    modifier: Modifier,
    onRemove: () -> Unit,
) {
    val label = stringResource(R.string.school_work_remove, name)
    IconButton(onClick = onRemove, modifier = modifier) {
        Box(Modifier.size(32.dp).background(MaterialTheme.colorScheme.surface, CircleShape), Alignment.Center) {
            Icon(painterResource(ZoonkR.drawable.ic_close), label, Modifier.size(18.dp))
        }
    }
}
