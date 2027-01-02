package com.zoonk.android.feature.activities

import androidx.compose.foundation.layout.Column
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.activities.sorting.StepResult
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonk

@Composable
internal fun stepLabel(
    position: Int,
    had: Int?,
): String =
    when (had) {
        null -> stringResource(R.string.activities_find_error_step, position)
        position -> stringResource(R.string.activities_sorting_step_where_you_had_it, position)
        else -> stringResource(R.string.activities_sorting_step_you_had_it_at, position, had)
    }

@Composable
internal fun StepMark(
    position: Int,
    result: StepResult?,
) {
    val had = result?.learnerPosition
    val colors = MaterialTheme.colorScheme
    val strike = MaterialTheme.zoonk.destructive
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        if (had == position) {
            MarkIcon(R.drawable.ic_check, size = ORDER_MARK_SIZE, tint = colors.onTertiaryContainer)
        } else {
            if (had != null) {
                val digits = MaterialTheme.typography.labelSmall.withTabularFigures()
                Text(
                    "$had",
                    color = colors.onSurfaceVariant,
                    style = digits.copy(lineHeight = digits.fontSize),
                    modifier =
                        Modifier.drawWithContent {
                            drawContent()
                            val y = size.height / 2
                            drawLine(strike, Offset(0f, y), Offset(size.width, y), 1.dp.toPx())
                        },
                )
            }
            val number = MaterialTheme.typography.labelLarge.withTabularFigures()
            Text(
                "$position",
                color = if (result == null) colors.onSurfaceVariant else colors.onTertiaryContainer,
                style = number.copy(fontWeight = FontWeight.SemiBold, lineHeight = number.fontSize),
            )
        }
    }
}
