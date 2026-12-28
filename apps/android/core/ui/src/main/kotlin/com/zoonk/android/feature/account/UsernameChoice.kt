package com.zoonk.android.feature.account

import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

enum class UsernameStatus { Idle, Checking, Available, Taken, Invalid }

/** A username being typed in [field]: checked as it's typed, and suggested to whoever has none. Saving has the last word. */
@Stable
class UsernameChoice(
    private val account: AccountStore,
    saved: String,
    val field: TextFieldState,
    private val scope: CoroutineScope,
    private val onChange: () -> Unit = {},
) {
    var saved = saved
        private set

    /** What the field holds as core keeps it (`normalizeUsername`), so the field never rewrites the learner's typing. */
    val username get() =
        field.text
            .trim()
            .toString()
            .lowercase()

    var status by mutableStateOf(UsernameStatus.Idle)
        private set

    val canSave get() = isUsernameSyntaxValid(username) && status != UsernameStatus.Taken && status != UsernameStatus.Checking

    private var check: Job? = null

    init {
        scope.launch(start = CoroutineStart.UNDISPATCHED) { snapshotFlow { username }.collect(::check) }
        if (username.isEmpty()) {
            scope.launch {
                val suggestion = account.usernameSuggestion() ?: return@launch
                if (username.isEmpty()) field.setTextAndPlaceCursorAtEnd(suggestion)
            }
        }
    }

    private fun check(normalized: String) {
        onChange()
        check?.cancel()
        status =
            when {
                normalized == saved -> UsernameStatus.Idle
                !isUsernameSyntaxValid(normalized) -> if (normalized.isEmpty()) UsernameStatus.Idle else UsernameStatus.Invalid
                else -> UsernameStatus.Checking
            }
        if (status != UsernameStatus.Checking) return
        check =
            scope.launch {
                delay(CHECK_DELAY_MS)
                status =
                    when (account.isUsernameAvailable(normalized)) {
                        true -> UsernameStatus.Available
                        false -> UsernameStatus.Taken
                        null -> UsernameStatus.Idle
                    }
            }
    }

    fun taken() {
        status = UsernameStatus.Taken
    }

    fun saved(username: String) {
        saved = username
        status = UsernameStatus.Idle
    }

    private companion object {
        const val CHECK_DELAY_MS = 300L
    }
}

/** `@zoonk/auth/username-rules`: 3 to 30 letters, numbers or underscores. */
fun isUsernameSyntaxValid(username: String): Boolean =
    username.length in 3..USERNAME_MAX_LENGTH && username.all { it in 'a'..'z' || it in '0'..'9' || it == '_' }

const val USERNAME_MAX_LENGTH = 30
