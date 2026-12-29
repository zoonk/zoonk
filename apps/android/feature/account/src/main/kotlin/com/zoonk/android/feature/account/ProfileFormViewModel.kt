package com.zoonk.android.feature.account

import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.text.TextRange
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.SavedStateHandleSaveableApi
import androidx.lifecycle.viewmodel.compose.saveable
import com.zoonk.android.data.Visit
import com.zoonk.api.models.MeUser
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.launch

/**
 * A name and a username, as main's profile setup and profile page edit them: the username is
 * checked as it's typed, and saving has the last word.
 */
@OptIn(SavedStateHandleSaveableApi::class)
class ProfileFormViewModel(
    private val account: AccountStore,
    user: MeUser,
    handle: SavedStateHandle,
) : ViewModel() {
    private var savedName = user.name.trim()

    val visit = Visit()

    private val saveFailure = visit.outcome<AccountFailure>()

    val nameField = handle.saveable(key = "nameField", saver = TextFieldState.Saver) { TextFieldState(user.name, TextRange.Zero) }
    val name get() = nameField.text.toString()
    val usernameField = handle.saveable(key = "usernameField", saver = TextFieldState.Saver) { TextFieldState(user.username.orEmpty()) }

    /** Checked as it's typed; a change takes back why the last save failed. */
    val choice = UsernameChoice(account, user.username.orEmpty(), usernameField, viewModelScope) { saveFailure.clear() }
    val username get() = choice.username
    val usernameStatus get() = choice.status

    var isSaving by mutableStateOf(false)
        private set

    /** Why the save didn't go through, on this visit. */
    val failure get() = saveFailure.value

    /** A save that went through on this visit, which the page says once in the app's snackbars. */
    val saved = visit.outcome<Unit>()

    val isChanged: Boolean
        get() = name.trim() != savedName || username != choice.saved

    val isNameTooLong: Boolean
        get() = isNameChangeTooLong(name, savedName)

    val canSave: Boolean
        get() = !isSaving && name.isNotBlank() && !isNameTooLong && choice.canSave

    init {
        viewModelScope.launch(start = CoroutineStart.UNDISPATCHED) {
            snapshotFlow { name }.drop(1).collect { saveFailure.clear() }
        }
    }

    fun save() {
        if (!canSave) return
        isSaving = true
        val trimmedName = name.trim()
        val submittedUsername = username
        val started = visit.number
        viewModelScope.launch {
            try {
                val failure = account.saveProfile(trimmedName.takeIf { it != savedName }, submittedUsername)
                if (failure == AccountFailure.UsernameTaken) choice.taken()
                if (failure == null) saveFailure.clear() else saveFailure.send(started, failure)
                if (failure == null) {
                    savedName = trimmedName
                    choice.saved(submittedUsername)
                    saved.send(started, Unit)
                }
            } finally {
                isSaving = false
            }
        }
    }
}
