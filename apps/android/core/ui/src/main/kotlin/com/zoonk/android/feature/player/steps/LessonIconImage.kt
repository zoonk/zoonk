package com.zoonk.android.feature.player.steps

import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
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
    ink: Color? = null,
) {
    val context = LocalContext.current
    val iconSize = LessonIconSize.covering(with(LocalDensity.current) { size.toPx() })
    key(ink) {
        AsyncImage(
            model = remember(context, icon, iconSize, ink) { iconSize.request(context, icon, ink) },
            contentDescription = null,
            modifier = modifier.size(size),
        )
    }
}
