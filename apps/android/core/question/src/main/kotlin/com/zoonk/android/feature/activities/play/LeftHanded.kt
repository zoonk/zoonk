package com.zoonk.android.feature.activities.play

import androidx.compose.runtime.staticCompositionLocalOf

/** Whether the learner holds a neck in the right hand, which mirrors every drawing of one. */
class LeftHanded(
    val isOn: Boolean = false,
    val change: (Boolean) -> Unit = {},
)

val LocalLeftHanded = staticCompositionLocalOf { LeftHanded() }
