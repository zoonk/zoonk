package com.zoonk.android.feature.activities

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
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.core.net.toUri
import com.zoonk.android.R
import com.zoonk.android.feature.onboarding.PickedFile
import com.zoonk.android.feature.onboarding.start.cameraFile
import com.zoonk.android.feature.onboarding.start.picked
import com.zoonk.api.models.LessonStepAnswerActivityAnswer
import com.zoonk.api.models.SketchPhotoAnswer
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

/** Sends a photo of a drawing made on paper, where the screen can take one. */
val LocalSketchUpload = staticCompositionLocalOf<(suspend (PickedFile) -> String?)?> { null }

/** For a drawing made on paper: a photo taken now, or one already on the device. */
@Composable
internal fun SketchPhotoButton(
    enabled: Boolean,
    upload: suspend (PickedFile) -> String?,
    modifier: Modifier = Modifier,
    choose: (LessonStepAnswerActivityAnswer.SketchPhotoAnswerValue) -> Unit,
) {
    val context = LocalContext.current
    val resolver = context.contentResolver
    val scope = rememberCoroutineScope()
    var cameraPath by rememberSaveable { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var open by remember { mutableStateOf(false) }
    var failed by remember { mutableStateOf(false) }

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
    IconButton(enabled = enabled && !busy, onClick = { open = true }, modifier = modifier) {
        if (busy) {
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
