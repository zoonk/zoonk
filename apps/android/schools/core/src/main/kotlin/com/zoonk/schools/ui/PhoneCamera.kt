package com.zoonk.schools.ui

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.provider.Settings
import androidx.activity.compose.LocalActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.compose.CameraXViewfinder
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
import androidx.camera.core.SurfaceRequest
import androidx.camera.core.resolutionselector.AspectRatioStrategy
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.core.resolutionselector.ResolutionStrategy
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.lifecycle.awaitInstance
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.core.content.ContextCompat
import androidx.core.net.toUri
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.zoonk.android.ui.components.Button
import com.zoonk.schools.R
import com.zoonk.schools.paper.Point
import kotlinx.coroutines.awaitCancellation
import java.util.concurrent.Executors
import android.util.Size as PixelSize

/** Whether this device can look at paper for somebody, and how to change a no. */
class CameraAccess internal constructor(
    val isAllowed: Boolean,
    /** They said no, now or before, so only a button that says what it's for asks again. */
    val isRefused: Boolean,
    val turnOn: () -> Unit,
)

/** Asks for the camera as the screen that needs it opens. */
@Composable
fun rememberCameraAccess(): CameraAccess {
    val context = LocalContext.current
    val activity = LocalActivity.current

    fun check() = ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
    var isAllowed by remember { mutableStateOf(check()) }
    var isRefused by remember { mutableStateOf(false) }
    val ask =
        rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
            isAllowed = granted
            isRefused = !granted
        }

    // They may have turned it on in the phone's settings and come back.
    LifecycleResumeEffect(Unit) {
        isAllowed = check()
        onPauseOrDispose { }
    }
    LaunchedEffect(Unit) { if (!isAllowed) ask.launch(Manifest.permission.CAMERA) }

    return CameraAccess(isAllowed, isRefused) {
        // Android asks once more, and after a second no only its settings can turn it on.
        if (activity?.shouldShowRequestPermissionRationale(Manifest.permission.CAMERA) == true) {
            ask.launch(Manifest.permission.CAMERA)
        } else {
            context.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, "package:${context.packageName}".toUri()))
        }
    }
}

/** What stands where the picture would, once the camera can't open: [words] say what to do instead. */
@Composable
fun CameraOff(
    access: CameraAccess,
    words: String,
) {
    Text(words, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyLarge)
    if (!access.isAllowed) Button(onClick = access.turnOn) { Text(stringResource(R.string.school_camera_turn_on)) }
}

/**
 * What the back camera sees, filling its room, with [onFrame] reading it on a thread of its own: one picture at a time, the right way
 * up, and gone as soon as it's read. None is kept or sent. The screen stays on, and [onMissing] says there's no camera at all.
 */
@Composable
fun PhoneCamera(
    label: String,
    onFrame: (ImageProxy) -> Unit,
    onMissing: () -> Unit,
    modifier: Modifier = Modifier,
    overlay: @Composable BoxScope.() -> Unit = {},
) {
    val context = LocalContext.current
    val view = LocalView.current
    val owner = LocalLifecycleOwner.current
    val read by rememberUpdatedState(onFrame)
    val missing by rememberUpdatedState(onMissing)
    var surface by remember { mutableStateOf<SurfaceRequest?>(null) }

    DisposableEffect(view) {
        view.keepScreenOn = true
        onDispose { view.keepScreenOn = false }
    }

    LaunchedEffect(owner) {
        val reading = Executors.newSingleThreadExecutor()
        val provider = ProcessCameraProvider.awaitInstance(context)
        val camera =
            listOf(CameraSelector.DEFAULT_BACK_CAMERA, CameraSelector.DEFAULT_FRONT_CAMERA).firstOrNull(provider::hasCamera)
        if (camera == null) {
            missing()
            return@LaunchedEffect
        }
        val preview =
            Preview
                .Builder()
                .setResolutionSelector(SAME_SHAPE)
                .build()
                .apply { setSurfaceProvider { surface = it } }
        val analysis =
            ImageAnalysis
                .Builder()
                .setResolutionSelector(SAME_SHAPE)
                .setOutputImageRotationEnabled(true)
                .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                .build()
        analysis.setAnalyzer(reading) { frame -> frame.use(read) }
        try {
            provider.bindToLifecycle(owner, camera, preview, analysis)
            awaitCancellation()
        } finally {
            provider.unbind(preview, analysis)
            reading.shutdown()
        }
    }

    // What's drawn over the picture ends where the picture does.
    Box(modifier.clipToBounds().background(MaterialTheme.colorScheme.surfaceContainerHigh).semantics { contentDescription = label }) {
        surface?.let { CameraXViewfinder(it, Modifier.fillMaxSize()) }
        overlay()
    }
}

/** Where a place in a camera's [picture] is on a [view] it fills: its longer side is cut at both ends. */
class OnView(
    view: Size,
    picture: Size,
) {
    private val scale = maxOf(view.width / picture.width, view.height / picture.height)
    private val left = (view.width - picture.width * scale) / 2
    private val top = (view.height - picture.height * scale) / 2

    fun of(place: Point) = Offset(left + place.x.toFloat() * scale, top + place.y.toFloat() * scale)

    /** Around [places], in order and back to the first. */
    fun around(places: List<Point>): Path =
        Path().apply {
            places.map(::of).forEachIndexed { index, (x, y) -> if (index == 0) moveTo(x, y) else lineTo(x, y) }
            close()
        }
}

/** What's drawn and what's read are the same picture, sharp enough for a card nine meters away. */
private val SAME_SHAPE =
    ResolutionSelector
        .Builder()
        .setAspectRatioStrategy(AspectRatioStrategy.RATIO_16_9_FALLBACK_AUTO_STRATEGY)
        .setResolutionStrategy(ResolutionStrategy(PixelSize(1920, 1080), ResolutionStrategy.FALLBACK_RULE_CLOSEST_LOWER_THEN_HIGHER))
        .build()
