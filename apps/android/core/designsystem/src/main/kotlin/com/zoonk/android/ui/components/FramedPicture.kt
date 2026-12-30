package com.zoonk.android.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.dp
import coil3.compose.AsyncImage
import com.zoonk.android.feature.player.model.PictureArea
import com.zoonk.android.ui.theme.ZoonkRadius
import kotlin.math.roundToInt

/** Lays a picture out so that its [frame] fills the box around it, which cuts the rest. */
fun Modifier.showing(frame: PictureArea): Modifier =
    layout { measurable, constraints ->
        val box = constraints.maxWidth to constraints.maxHeight
        val whole =
            measurable.measure(
                Constraints.fixed((box.first / frame.width).roundToInt(), (box.second / frame.height).roundToInt()),
            )
        layout(box.first, box.second) {
            whole.place(-(whole.width * frame.x).roundToInt(), -(whole.height * frame.y).roundToInt())
        }
    }

/** The box a real picture of a product is cut to, a card's on its page and a screen's in its lesson. */
@Composable
fun ProductPictureBox(
    ratio: Float,
    modifier: Modifier = Modifier,
    content: @Composable BoxScope.() -> Unit,
) {
    val shape = RoundedCornerShape(ZoonkRadius.xl)
    Box(
        modifier
            .aspectRatio(ratio)
            .clip(shape)
            .background(MaterialTheme.colorScheme.surfaceContainerHigh)
            .border(1.dp, MaterialTheme.colorScheme.outlineVariant, shape),
        content = content,
    )
}

/** The [frame] of the picture at [url], filling the box it's in. Draws nothing outside [LocalPrivatePictures]. */
@Composable
fun FramedPicture(
    url: String,
    alt: String?,
    frame: PictureArea,
    modifier: Modifier = Modifier,
    onError: () -> Unit = {},
) {
    val pictures = LocalPrivatePictures.current ?: return
    val context = LocalContext.current
    AsyncImage(
        model = remember(url, pictures.session) { pictures.images.request(context, url, pictures.session) },
        imageLoader = pictures.images.loader,
        contentDescription = alt,
        modifier = modifier.showing(frame),
        contentScale = ContentScale.Crop,
        onError = { onError() },
    )
}
