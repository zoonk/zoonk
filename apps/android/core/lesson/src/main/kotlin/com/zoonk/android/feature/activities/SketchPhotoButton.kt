package com.zoonk.android.feature.activities

import android.content.ContentResolver
import android.content.pm.PackageManager
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.size
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.core.net.toUri
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.data.Visit
import com.zoonk.android.feature.onboarding.PickedFile
import com.zoonk.android.feature.onboarding.start.cameraFile
import com.zoonk.android.feature.onboarding.start.picked
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.api.models.LessonStepAnswerActivityAnswer.SketchPhotoAnswerValue
import com.zoonk.api.models.SketchPhotoAnswer
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch

val LocalSketchUpload = staticCompositionLocalOf<SketchPhotoModel?> { null }

@Composable
fun sketchPhotoModel(
    stepId: String,
    reopened: String? = null,
    upload: suspend (PickedFile) -> String?,
): SketchPhotoModel {
    val resolver = LocalContext.current.applicationContext.contentResolver
    return viewModel(key = "sketch-photo:$stepId:$reopened") { SketchPhotoModel(resolver, upload) }
}

class SketchPhotoModel internal constructor(
    private val resolver: ContentResolver,
    private val upload: suspend (PickedFile) -> String?,
) : ViewModel() {
    private var request: Job? = null
    internal val visit =
        Visit(onEnd = {
            request?.cancel()
            busy = false
        })
    internal val answer = visit.outcome<SketchPhotoAnswerValue>()
    internal val failed = visit.outcome<Unit>()

    internal var busy by mutableStateOf(false)
        private set

    internal fun send(
        uri: Uri,
        captured: Boolean = false,
    ) {
        if (busy) return
        val started = visit.number
        busy = true
        request =
            viewModelScope.launch {
                try {
                    val path = upload(resolver.picked(uri))
                    if (path == null) {
                        failed.send(started, Unit)
                    } else {
                        answer.send(started, SketchPhotoAnswerValue(SketchPhotoAnswer(SketchPhotoAnswer.Kind.SKETCH_PHOTO, path)))
                    }
                } catch (e: CancellationException) {
                    throw e
                } catch (_: Exception) {
                    failed.send(started, Unit)
                } finally {
                    if (started == visit.number) busy = false
                    if (captured) resolver.delete(uri, null, null)
                }
            }
    }
}

@Composable
internal fun SketchPhotoButton(
    enabled: Boolean,
    model: SketchPhotoModel,
    modifier: Modifier = Modifier,
    choose: (SketchPhotoAnswerValue) -> Unit,
) {
    val context = LocalContext.current
    val resolver = context.contentResolver
    var cameraPath by rememberSaveable { mutableStateOf<String?>(null) }
    var open by remember { mutableStateOf(false) }

    VisitOf(model.visit)
    ActOn(model.answer, choose)
    ActOn(model.failed) {
        android.widget.Toast
            .makeText(context, R.string.player_sketch_failed, android.widget.Toast.LENGTH_LONG)
            .show()
    }

    val camera =
        rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { taken ->
            val uri = cameraPath?.toUri()
            cameraPath = null
            if (uri != null) {
                if (taken) model.send(uri, true) else resolver.delete(uri, null, null)
            }
        }
    val library = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri -> uri?.let { model.send(it) } }
    IconButton(enabled = enabled && !model.busy, onClick = { open = true }, modifier = modifier) {
        if (model.busy) {
            CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.dp)
        } else {
            Icon(painterResource(R.drawable.ic_photo_camera), contentDescription = stringResource(R.string.player_sketch_add))
        }
        DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
            if (context.packageManager.hasSystemFeature(PackageManager.FEATURE_CAMERA_ANY)) {
                DropdownMenuItem(text = { Text(stringResource(R.string.onboarding_attach_take_photo)) }, onClick = {
                    open = false
                    val uri = cameraFile(context)
                    cameraPath = uri.toString()
                    try {
                        camera.launch(uri)
                    } catch (
                        _: SecurityException,
                    ) {
                        model.failed.send(model.visit.number, Unit)
                    } catch (_: android.content.ActivityNotFoundException) {
                        model.failed.send(model.visit.number, Unit)
                    }
                })
            }
            DropdownMenuItem(text = { Text(stringResource(R.string.onboarding_attach_photo_library)) }, onClick = {
                open = false
                library.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
            })
        }
    }
}
