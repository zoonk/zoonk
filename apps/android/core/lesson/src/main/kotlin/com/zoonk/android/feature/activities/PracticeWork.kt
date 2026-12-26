package com.zoonk.android.feature.activities

import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.Saver
import androidx.compose.runtime.saveable.autoSaver
import androidx.compose.runtime.saveable.rememberSaveable
import kotlinx.serialization.json.Json

internal class PracticeWork(
    val fields: Map<String, String>,
    val edit: (String, String) -> Unit,
)

internal val LocalPracticeWork = compositionLocalOf<PracticeWork?> { null }

@Composable
internal inline fun <reified T> restoredWork(
    name: String,
    noinline initial: () -> T,
): T {
    val work = LocalPracticeWork.current
    return remember(name) {
        val saved = work?.fields?.get(name)
        if (saved == null) initial() else runCatching { Json.decodeFromString<T>(saved) }.getOrElse { initial() }
    }
}

internal class Previous<T>(
    var value: T,
)

@Composable
internal inline fun <reified T> ReportWork(
    name: String,
    value: T,
) {
    val work = LocalPracticeWork.current ?: return
    val previous = remember(name) { Previous(value) }
    if (previous.value != value) {
        SideEffect {
            previous.value = value
            work.edit(name, Json.encodeToString(value))
        }
    }
}

internal inline fun <reified T> workSaver(): Saver<T, String> =
    Saver(save = { Json.encodeToString(it) }, restore = { Json.decodeFromString<T>(it) })

@Composable
internal inline fun <reified T> rememberWork(
    name: String,
    stateSaver: Saver<T, out Any> = autoSaver(),
    noinline valid: (T) -> Boolean = { true },
    noinline init: () -> MutableState<T>,
): MutableState<T> {
    val work = LocalPracticeWork.current
    val state =
        rememberSaveable(stateSaver = stateSaver) {
            val saved = work?.fields?.get(name)
            if (saved == null) {
                init()
            } else {
                runCatching {
                    mutableStateOf(Json.decodeFromString<T>(saved).also { require(valid(it)) })
                }.getOrElse { init() }
            }
        }
    if (work != null) ReportWork(name, state.value)
    return state
}

@Composable
internal fun rememberWorkText(
    name: String,
    initial: String,
) = rememberTextFieldState(restoredWork(name) { initial }).also { ReportWork(name, it.text.toString()) }
