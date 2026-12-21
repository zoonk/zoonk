package com.zoonk.android.feature.player

import android.content.pm.PackageManager
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.core.net.toUri
import com.zoonk.android.R
import com.zoonk.android.feature.onboarding.PickedFile
import com.zoonk.android.feature.onboarding.start.cameraFile
import com.zoonk.android.feature.onboarding.start.picked
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.api.models.LessonStepAnswerActivityAnswer
import com.zoonk.api.models.SketchPhotoAnswer
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

@Composable
internal fun SketchPhotoButton(
    stepId: String,
    answer: LessonStepAnswerActivityAnswer?,
    enabled: Boolean,
    prepare: suspend () -> Unit,
    upload: suspend (PickedFile) -> String?,
    choose: (LessonStepAnswerActivityAnswer.SketchPhotoAnswerValue?) -> Unit,
) {
    val context = LocalContext.current
    val resolver = context.contentResolver
    val scope = rememberCoroutineScope()
    var cameraPath by rememberSaveable { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var open by remember { mutableStateOf(false) }
    var failed by remember { mutableStateOf(false) }
    LaunchedEffect(stepId) { prepare() }

    fun send(
        uri: Uri,
        captured: Boolean = false,
    ) {
        busy = true
        scope.launch {
            try {
                val path = upload(resolver.picked(uri))
                failed = path == null
                if (path != null) {
                    choose(
                        LessonStepAnswerActivityAnswer.SketchPhotoAnswerValue(SketchPhotoAnswer(SketchPhotoAnswer.Kind.SKETCH_PHOTO, path)),
                    )
                }
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                failed = true
            } finally {
                busy = false
                if (captured) resolver.delete(uri, null, null)
            }
        }
    }
    val camera =
        rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { taken ->
            val uri = cameraPath?.toUri()
            cameraPath = null
            if (uri != null) {
                if (taken) send(uri, true) else resolver.delete(uri, null, null)
            }
        }
    val library = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri -> uri?.let { send(it) } }
    val remove = answer is LessonStepAnswerActivityAnswer.SketchPhotoAnswerValue
    OutlinedButton(enabled = enabled && !busy, onClick = { if (remove) choose(null) else open = true }) {
        Text(stringResource(if (remove) R.string.player_sketch_remove else R.string.player_sketch_add))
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
                        failed = true
                    } catch (_: android.content.ActivityNotFoundException) {
                        failed = true
                    }
                })
            }
            DropdownMenuItem(text = { Text(stringResource(R.string.onboarding_attach_photo_library)) }, onClick = {
                open = false
                library.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
            })
        }
    }
    if (failed) {
        LaunchedEffect(Unit) {
            android.widget.Toast
                .makeText(context, R.string.player_sketch_failed, android.widget.Toast.LENGTH_LONG)
                .show()
            failed =
                false
        }
    }
}
