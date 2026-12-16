package com.zoonk.android.feature.player.steps

import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Dp
import coil3.compose.AsyncImage
import com.zoonk.api.models.LessonIcon

/**
 * A lesson's icon, drawn from the smaller file when that's sharp enough. It's decorative, since the
 * words beside it say the same thing, and its room stays empty while it loads or when it can't.
 */
@Composable
fun LessonIconImage(
    icon: LessonIcon,
    size: Dp,
    modifier: Modifier = Modifier,
) {
    val sharpFromSmall = with(LocalDensity.current) { size.toPx() <= SMALL_ICON_PIXELS }
    AsyncImage(
        model = if (sharpFromSmall) icon.smallUrl else icon.url,
        contentDescription = null,
        modifier = modifier.size(size),
    )
}

private const val SMALL_ICON_PIXELS = 96
