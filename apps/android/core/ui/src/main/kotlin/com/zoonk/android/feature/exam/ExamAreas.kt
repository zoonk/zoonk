package com.zoonk.android.feature.exam

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.Subject
import com.zoonk.android.ui.components.colors
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.api.models.ExamAreaColorKey

/**
 * An exam area's dot, beside its name, growing with the text as every mark does. Its color is the one the API
 * gives the area, the same on every page of the goal; an unnamed area's is `General`.
 */
@Composable
fun AreaDot(
    colorKey: ExamAreaColorKey?,
    modifier: Modifier = Modifier,
) {
    val color = Subject.of(colorKey?.value).colors.color
    Canvas(modifier.size(10.dp * glyphScale())) { drawCircle(color) }
}
