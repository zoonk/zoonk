package com.zoonk.android.ui.format

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R

/** Main's `useFormatRange`: "450–570" with the language's own dash, one value when the ends read alike. */
@Composable
fun rangeText(
    low: String,
    high: String,
): String = if (low == high) low else stringResource(R.string.range, low, high)
