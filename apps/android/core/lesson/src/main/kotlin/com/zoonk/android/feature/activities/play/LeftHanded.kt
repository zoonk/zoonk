package com.zoonk.android.feature.activities.play

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import com.zoonk.android.data.LearningProfileStore
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import kotlinx.coroutines.launch

/** Whether the learner holds a neck in the right hand, which mirrors every drawing of one. */
class LeftHanded(
    val isOn: Boolean = false,
    val change: (Boolean) -> Unit = {},
)

val LocalLeftHanded = staticCompositionLocalOf { LeftHanded() }

/** Saved with the learner. A visitor's choice lasts as long as the app is open. */
@Composable
fun rememberLeftHanded(profile: LearningProfileStore): LeftHanded {
    val saved by profile.profile.collectShown()
    val scope = rememberCoroutineScope()
    var chosen by rememberSaveable { mutableStateOf<Boolean?>(null) }
    val isOn = saved.value?.leftHanded ?: chosen ?: false

    return remember(isOn, scope) {
        LeftHanded(isOn) {
            chosen = it
            scope.launch { profile.setLeftHanded(it) }
        }
    }
}
