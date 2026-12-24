package com.zoonk.schools.enter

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
import androidx.camera.core.Preview
import androidx.camera.core.SurfaceRequest
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.lifecycle.awaitInstance
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.core.net.toUri
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.zoonk.android.ui.components.Button
import com.zoonk.schools.R
import kotlinx.coroutines.awaitCancellation
import java.util.concurrent.Executors

/** Looks at the camera until a card is in front of it. Each picture is read on this device and dropped: none is kept or sent. */
@Composable
internal fun CardCamera(onSquare: (String) -> Unit) {
    val context = LocalContext.current
    val activity = LocalActivity.current

    fun isAllowed() = ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
    var allowed by remember { mutableStateOf(isAllowed()) }
    var isRefused by remember { mutableStateOf(false) }
    val ask =
        rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
            allowed = granted
            isRefused = !granted
        }

    // They may have turned it on in the phone's settings and come back.
    LifecycleResumeEffect(Unit) {
        allowed = isAllowed()
        onPauseOrDispose { }
    }
    LaunchedEffect(Unit) { if (!allowed) ask.launch(Manifest.permission.CAMERA) }

    var hasCamera by remember { mutableStateOf(true) }
    if (allowed && hasCamera) {
        Viewfinder(onSquare, onMissing = { hasCamera = false })
        return
    }
    if (!isRefused && !allowed) return
    Text(
        stringResource(R.string.school_enter_camera_off),
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.typography.bodyLarge,
    )
    if (!allowed) {
        Button(onClick = {
            // Android asks once more, and after a second no only its settings can turn it on.
            if (activity?.shouldShowRequestPermissionRationale(Manifest.permission.CAMERA) == true) {
                ask.launch(Manifest.permission.CAMERA)
            } else {
                context.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, "package:${context.packageName}".toUri()))
            }
        }) { Text(stringResource(R.string.school_enter_camera_turn_on)) }
    }
}

@Composable
private fun Viewfinder(
    onSquare: (String) -> Unit,
    onMissing: () -> Unit,
) {
    val context = LocalContext.current
    val owner = LocalLifecycleOwner.current
    val read by rememberUpdatedState(onSquare)
    val missing by rememberUpdatedState(onMissing)
    var surface by remember { mutableStateOf<SurfaceRequest?>(null) }

    LaunchedEffect(owner) {
        val reading = Executors.newSingleThreadExecutor()
        val main = ContextCompat.getMainExecutor(context)
        val provider = ProcessCameraProvider.awaitInstance(context)
        val camera =
            listOf(CameraSelector.DEFAULT_BACK_CAMERA, CameraSelector.DEFAULT_FRONT_CAMERA).firstOrNull(provider::hasCamera)
        if (camera == null) {
            missing()
            return@LaunchedEffect
        }
        val preview = Preview.Builder().build().apply { setSurfaceProvider { surface = it } }
        val analysis = ImageAnalysis.Builder().setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST).build()
        val square = SquareReader()
        analysis.setAnalyzer(reading) { frame -> frame.use { square.read(it)?.let { text -> main.execute { read(text) } } } }
        try {
            provider.bindToLifecycle(owner, camera, preview, analysis)
            awaitCancellation()
        } finally {
            provider.unbind(preview, analysis)
            reading.shutdown()
        }
    }

    val seen = stringResource(R.string.school_enter_camera)
    Box(
        Modifier
            .fillMaxWidth()
            .widthIn(max = 420.dp)
            .aspectRatio(1f)
            .clip(RoundedCornerShape(24.dp))
            .background(MaterialTheme.colorScheme.surfaceContainerHigh)
            .semantics { contentDescription = seen },
        contentAlignment = Alignment.Center,
    ) {
        surface?.let { CameraXViewfinder(it, Modifier.fillMaxSize()) }
        Box(Modifier.fillMaxSize().padding(64.dp).border(4.dp, Color.White.copy(alpha = 0.9f), RoundedCornerShape(16.dp)))
    }
}
