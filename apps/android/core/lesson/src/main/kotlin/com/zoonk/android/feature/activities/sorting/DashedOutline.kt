package com.zoonk.android.feature.activities.sorting

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.dashedBorder

/** Main's `border-dashed` on a 12dp rounded card. */
internal fun Modifier.dashedOutline(
    color: Color,
    width: Dp = 1.dp,
) = dashedBorder(width, color, RoundedCornerShape(12.dp))
