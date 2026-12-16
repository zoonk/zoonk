package com.zoonk.android.feature.player.steps

import androidx.compose.runtime.Composable
import com.zoonk.android.data.value
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber

/** A whole number in the learner's digits. */
@Composable
fun count(value: Int): String = formatNumber(value.toDouble(), currentLocale())
