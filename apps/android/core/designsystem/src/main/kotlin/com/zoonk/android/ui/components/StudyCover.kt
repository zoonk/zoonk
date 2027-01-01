package com.zoonk.android.ui.components

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.scaffold.pageMargin
import com.zoonk.android.ui.theme.ZoonkRadius

private val artWidth = 208.dp
private val inset = 32.dp
private val wordsWidth = 512.dp

@Composable
fun StudyCover(
    wide: Boolean,
    art: @Composable (modifier: Modifier, size: Dp, width: Dp?) -> Unit,
    modifier: Modifier = Modifier,
    tag: (@Composable (Modifier) -> Unit)? = null,
    body: @Composable () -> Unit,
) {
    if (wide) {
        Box(
            modifier.fillMaxWidth().clip(RoundedCornerShape(ZoonkRadius.xl)).heightIn(min = 224.dp),
            contentAlignment = Alignment.BottomStart,
        ) {
            art(Modifier.matchParentSize(), 160.dp, artWidth)
            Column(
                Modifier
                    .padding(start = inset, top = inset, end = artWidth, bottom = inset)
                    .widthIn(max = wordsWidth),
            ) { body() }
            tag?.invoke(Modifier.align(Alignment.TopEnd).padding(12.dp))
        }
        return
    }

    val height =
        with(LocalDensity.current) {
            (
                LocalWindowInfo.current.containerSize.height
                    .toDp() * 0.18f
            ).coerceIn(104.dp, 152.dp)
        }
    Column(modifier.fillMaxWidth()) {
        Box {
            art(Modifier.bleed(pageMargin()).fillMaxWidth().height(height), minOf(112.dp, height * 0.82f), null)
            tag?.invoke(Modifier.align(Alignment.TopEnd).padding(vertical = 12.dp))
        }
        Spacer(Modifier.height(16.dp))
        body()
    }
}
