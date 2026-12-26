package com.zoonk.schools.enter

import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import com.zoonk.schools.R
import com.zoonk.schools.ui.CameraOff
import com.zoonk.schools.ui.PhoneCamera
import com.zoonk.schools.ui.rememberCameraAccess

/** Looks at the camera until a card is in front of it. */
@Composable
internal fun CardCamera(onSquare: (String) -> Unit) {
    val access = rememberCameraAccess()
    val main = ContextCompat.getMainExecutor(LocalContext.current)
    val read by rememberUpdatedState(onSquare)
    val square = remember { SquareReader() }
    var hasCamera by remember { mutableStateOf(true) }

    if (access.isAllowed && hasCamera) {
        PhoneCamera(
            label = stringResource(R.string.school_enter_camera),
            onFrame = { frame -> square.read(frame)?.let { text -> main.execute { read(text) } } },
            onMissing = { hasCamera = false },
            Modifier
                .fillMaxWidth()
                .widthIn(max = 420.dp)
                .aspectRatio(1f)
                .clip(RoundedCornerShape(24.dp)),
        ) {
            Box(Modifier.fillMaxSize().padding(64.dp).border(4.dp, Color.White.copy(alpha = 0.9f), RoundedCornerShape(16.dp)))
        }
    } else if (access.isRefused || access.isAllowed) {
        CameraOff(access, stringResource(R.string.school_enter_camera_off))
    }
}
