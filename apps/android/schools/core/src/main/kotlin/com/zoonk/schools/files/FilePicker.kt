package com.zoonk.schools.files

import android.Manifest
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.pm.PackageManager
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts.OpenMultipleDocuments
import androidx.activity.result.contract.ActivityResultContracts.PickMultipleVisualMedia
import androidx.activity.result.contract.ActivityResultContracts.PickVisualMedia
import androidx.activity.result.contract.ActivityResultContracts.RequestPermission
import androidx.activity.result.contract.ActivityResultContracts.TakePicture
import androidx.compose.foundation.layout.Box
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.core.content.ContextCompat
import androidx.core.net.toUri
import com.zoonk.android.R
import com.zoonk.android.feature.onboarding.cameraFile
import com.zoonk.android.ui.components.DropdownMenu

/** What the schools' side keeps of a document (the web's `WORK_DOCUMENTS`), and a photo of a page. */
private val DOCUMENT_TYPES =
    arrayOf(
        "application/pdf",
        "application/vnd.oasis.opendocument.text",
        "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "image/*",
        "text/csv",
        "text/plain",
    )

/** The device's own camera, photos and files. */
@Stable
class FilePicker internal constructor(
    val hasCamera: Boolean,
    val takePhoto: () -> Unit,
    val pickPhotos: () -> Unit,
    val pickFiles: () -> Unit,
)

/** [onPicked] hears what came back, also when Android closed the app behind the camera. Nothing picked says nothing. */
@Composable
fun rememberFilePicker(onPicked: (List<PickedToSend>) -> Unit): FilePicker {
    val context = LocalContext.current
    val resolver = context.contentResolver
    val current by rememberUpdatedState(onPicked)
    var taking by rememberSaveable { mutableStateOf<String?>(null) }
    val give = { uris: List<Uri> -> if (uris.isNotEmpty()) current(uris.map { PickedToSend(resolver, it) }) }

    val photos = rememberLauncherForActivityResult(PickMultipleVisualMedia()) { give(it) }
    val files = rememberLauncherForActivityResult(OpenMultipleDocuments()) { give(it) }
    val pickPhotos = { photos.launch(PickVisualMediaRequest(PickVisualMedia.ImageOnly)) }

    val camera =
        rememberLauncherForActivityResult(TakePicture()) { isTaken ->
            val uri = taking?.toUri()
            taking = null
            if (uri != null) {
                if (isTaken) current(listOf(PickedToSend(resolver, uri, isTaken = true))) else resolver.delete(uri, null, null)
            }
        }
    val openCamera = {
        val uri = cameraFile(context)
        taking = uri.toString()
        try {
            camera.launch(uri)
        } catch (_: ActivityNotFoundException) {
            taking = null
            pickPhotos()
        }
    }
    // An app that reads cards with the camera must be allowed it before another app's may take a photo for it. Without it, the
    // page can still be photographed first and picked here.
    val permission = rememberLauncherForActivityResult(RequestPermission()) { if (it) openCamera() else pickPhotos() }

    return FilePicker(
        hasCamera = remember(context) { context.packageManager.hasSystemFeature(PackageManager.FEATURE_CAMERA_ANY) },
        takePhoto = { if (context.mayUseCamera()) openCamera() else permission.launch(Manifest.permission.CAMERA) },
        pickPhotos = pickPhotos,
        pickFiles = { files.launch(DOCUMENT_TYPES) },
    )
}

private fun Context.mayUseCamera() =
    ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED

/** [button] opens the ways to add a photo: the camera or the photos, and a document where [takesFiles]. One way opens at once. */
@Composable
fun AddFile(
    picker: FilePicker,
    modifier: Modifier = Modifier,
    takesFiles: Boolean = false,
    button: @Composable (open: () -> Unit) -> Unit,
) {
    var isOpen by rememberSaveable { mutableStateOf(false) }
    Box(modifier) {
        button { if (picker.hasCamera || takesFiles) isOpen = true else picker.pickPhotos() }
        DropdownMenu(expanded = isOpen, onDismissRequest = { isOpen = false }) {
            val pick = { way: () -> Unit ->
                isOpen = false
                way()
            }
            if (picker.hasCamera) {
                Way(R.string.onboarding_attach_take_photo, R.drawable.ic_photo_camera) { pick(picker.takePhoto) }
            }
            Way(R.string.onboarding_attach_photo_library, R.drawable.ic_photo_library) { pick(picker.pickPhotos) }
            if (takesFiles) Way(R.string.onboarding_attach_choose_file, R.drawable.ic_description) { pick(picker.pickFiles) }
        }
    }
}

@Composable
private fun Way(
    words: Int,
    icon: Int,
    onClick: () -> Unit,
) {
    DropdownMenuItem(
        text = { Text(stringResource(words)) },
        onClick = onClick,
        leadingIcon = { Icon(painterResource(icon), contentDescription = null) },
    )
}
