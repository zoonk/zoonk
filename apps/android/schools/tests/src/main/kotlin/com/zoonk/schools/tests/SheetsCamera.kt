package com.zoonk.schools.tests

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.schools.R
import com.zoonk.schools.ui.CameraOff
import com.zoonk.schools.ui.OnView
import com.zoonk.schools.ui.PhoneCamera
import com.zoonk.schools.ui.rememberCameraAccess
import com.zoonk.schools.ui.toGray

private const val RING_SHARE = 0.011f
private const val LINE_SHARE = 0.004f

private class Frame(
    val seen: Seen,
    val size: Size,
)

/** The camera over a pile, with the sheet's edge and a ring on every mark it read. While it [isPaused], a person is answering. */
@Composable
internal fun SheetsCamera(
    book: PileBook,
    model: PileViewModel,
    isPaused: Boolean,
    onMissing: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val access = rememberCameraAccess()
    var hasCamera by remember { mutableStateOf(true) }
    if (!access.isAllowed || !hasCamera) {
        Column(modifier.padding(24.dp), Arrangement.spacedBy(16.dp, Alignment.CenterVertically)) {
            if (access.isRefused || access.isAllowed) CameraOff(access, stringResource(R.string.school_tests_camera_off))
        }
        return
    }

    val main = ContextCompat.getMainExecutor(LocalContext.current)
    val paused by rememberUpdatedState(isPaused)
    var last by remember { mutableStateOf<Frame?>(null) }
    val right = MaterialTheme.colorScheme.tertiary
    val wrong = MaterialTheme.zoonk.warning

    PhoneCamera(
        label = stringResource(R.string.school_tests_camera),
        onFrame = { picture ->
            val reader = model.reader
            if (reader != null && !paused) {
                val seen = reader.read(picture.toGray())
                val size = Size(picture.width.toFloat(), picture.height.toFloat())
                main.execute {
                    last = Frame(seen, size)
                    if (model.reader === reader) model.onSeen(seen)
                }
            }
        },
        onMissing = {
            hasCamera = false
            onMissing()
        },
        modifier,
    ) {
        Canvas(Modifier.fillMaxSize()) {
            val frame = last?.takeUnless { paused } ?: return@Canvas
            val reading = (frame.seen as? Seen.Sheet)?.reading ?: return@Canvas
            val onView = OnView(size, frame.size)
            val long = size.maxDimension
            val line = long * LINE_SHARE
            drawPath(onView.around(reading.outline), Color.White.copy(alpha = 0.8f), style = Stroke(line, join = StrokeJoin.Round))
            for (row in reading.rows) {
                val mark = row.answer?.let(row.bubbles::getOrNull) ?: continue
                val color = if (book.isRight(reading.variant, row.number, row.answer)) right else wrong
                drawCircle(color, long * RING_SHARE, onView.of(mark.place), style = Stroke(line))
            }
        }
    }
}
