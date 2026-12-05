package com.zoonk.android.feature.subscription

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.ui.components.AllowanceReadout
import com.zoonk.android.ui.components.ReadoutWords
import com.zoonk.android.ui.components.comesBackReadout
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber

/**
 * Main's `LessonAllowance`: the free lessons drawn where a learner plans around them, what's left of how many as the
 * figure, when more come back beside it, and a cell for each lesson.
 */
@Composable
fun LessonAllowance(
    shown: ShownAllowance,
    modifier: Modifier = Modifier,
) {
    val locale = currentLocale()
    val left = formatNumber(shown.left.toDouble(), locale)
    val total = formatNumber(shown.total.toDouble(), locale)

    AllowanceReadout(
        left = shown.left,
        total = shown.total,
        leftWords = ReadoutWords(stringResource(R.string.limit_left_of_total, left, total), left),
        modifier = modifier,
        back = comesBackReadout(shown.limit),
    )
}
