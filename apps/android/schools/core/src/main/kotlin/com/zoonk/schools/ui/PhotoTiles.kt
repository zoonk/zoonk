package com.zoonk.schools.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.rememberTransformableState
import androidx.compose.foundation.gestures.transformable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.coerceIn
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import coil3.ImageLoader
import coil3.compose.AsyncImage
import coil3.request.ImageRequest
import com.zoonk.android.ui.components.LocalPrivatePictures
import com.zoonk.schools.R
import com.zoonk.android.R as ZoonkR

/** A board is wider than it's tall. */
private const val BOARD = 4f / 3
private const val ACROSS = 3
private val GAP = 10.dp
private val MOST_WIDE = 480.dp
val BOARD_TILE = RoundedCornerShape(12.dp)

/** Photos of the board, three across. [content] gives each tile its size and shape. */
@Composable
fun BoardTiles(content: @Composable (tile: Modifier) -> Unit) {
    BoxWithConstraints(Modifier.widthIn(max = MOST_WIDE).fillMaxWidth()) {
        val tile = Modifier.width((maxWidth - GAP * (ACROSS - 1)) / ACROSS).aspectRatio(BOARD).clip(BOARD_TILE)
        FlowRow(
            horizontalArrangement = Arrangement.spacedBy(GAP),
            verticalArrangement = Arrangement.spacedBy(GAP),
            maxItemsInEachRow = ACROSS,
        ) { content(tile) }
    }
}

/** A photo kept at the school, which opens as large as the screen. */
@Composable
fun PhotoTile(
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

/** Takes [name] out, from its tile's corner. */
@Composable
fun RemoveTile(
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
