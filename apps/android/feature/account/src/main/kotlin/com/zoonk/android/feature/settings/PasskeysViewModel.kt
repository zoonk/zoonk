package com.zoonk.android.feature.settings

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.serialization.saved
import androidx.lifecycle.viewModelScope
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.Visit
import com.zoonk.android.feature.account.AccountFailure
import com.zoonk.android.feature.account.AccountStore
import com.zoonk.android.feature.account.EmailCodeEntry
import com.zoonk.android.feature.account.PasskeyChange
import com.zoonk.android.feature.account.PasskeyResult
import com.zoonk.android.feature.account.PasskeyStep
import com.zoonk.android.feature.account.PasskeyStore
import com.zoonk.android.ui.SheetWindow
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable

/** What's open over the passkeys, kept through a reclaimed process: someone leaves for the code in their email. */
@Serializable
internal data class OpenPasskeys(
    val deleting: String? = null,
    val renaming: String? = null,
    val coding: PasskeyChange? = null,
    /** What none of their passkeys confirmed, and a code still can. */
    val unconfirmed: PasskeyChange? = null,
)

/** Main's `PasskeyList`: adding, renaming and deleting the passkeys of the account [session] shows. */
internal class PasskeysViewModel(
    private val passkeys: PasskeyStore,
    private val account: AccountStore,
    private val session: AuthenticatedSession,
    private val email: String,
    handle: SavedStateHandle,
) : ViewModel() {
    private var savedOpen by handle.saved { OpenPasskeys() }
    private var shownOpen by mutableStateOf(savedOpen)
    var open: OpenPasskeys
        get() = shownOpen
        private set(value) {
            shownOpen = value
            savedOpen = value
        }

    var running by mutableStateOf<PasskeyChange?>(null)
        private set
    private var change: Job? = null

    val window = SheetWindow()

    /** This visit to the page: leaving closes a prompt that hasn't answered and everything open over the list. */
    val visit =
        Visit {
            change?.cancel()
            open = OpenPasskeys()
        }
    val failed = visit.outcome<PasskeyResult>()
    private val renameFailure = visit.outcome<AccountFailure>()
    val renameFailed get() = renameFailure.value
    private val codeFailure = visit.outcome<AccountFailure>()

    /** Why [emailCode] sent nothing: said beside its button, which a snackbar would cover. */
    val codeFailed get() = codeFailure.value
    var isRenaming by mutableStateOf(false)
        private set

    val code =
        EmailCodeEntry(
            handle,
            viewModelScope,
            send = { account.sendConfirmationCode(session, email) },
            check = ::confirmWithCode,
        )

    fun add() = make(PasskeyChange.Add)

    fun delete() {
        open.deleting?.let { make(PasskeyChange.Delete(it)) }
    }

    fun askToDelete(id: String) {
        open = open.copy(deleting = id)
    }

    fun dismissDeletion() {
        if (running == null) open = open.copy(deleting = null)
    }

    fun startRenaming(id: String) {
        renameFailure.clear()
        open = open.copy(renaming = id)
    }

    fun stopRenaming() {
        if (!isRenaming) open = open.copy(renaming = null)
    }

    fun rename(name: String) {
        val id = open.renaming ?: return
        if (isRenaming) return
        isRenaming = true
        renameFailure.clear()
        val started = visit.number
        viewModelScope.launch {
            try {
                val failure = passkeys.rename(session, id, name)
                when {
                    failure != null -> renameFailure.send(started, failure)
                    started == visit.number -> open = open.copy(renaming = null)
                }
            } finally {
                isRenaming = false
            }
        }
    }

    fun emailCode() {
        val unconfirmed = open.unconfirmed ?: return
        codeFailure.clear()
        run(unconfirmed) { started -> sendCode(unconfirmed, started) }
    }

    fun closeCode() {
        if (code.isBusy) return
        open = open.copy(coding = null)
    }

    private fun make(change: PasskeyChange) =
        run(change) { started ->
            open = open.copy(unconfirmed = null)
            codeFailure.clear()
            settle(change, passkeys.carryOn(passkeys.start(change, session), session, window::shown), started)
        }

    /** A code that proves it's them closes its sheet, and what they were doing goes on. */
    private suspend fun confirmWithCode(typed: String): AccountFailure? {
        val change = open.coding ?: return null
        val asked = visit.number
        val step = passkeys.start(change, session, emailCode = typed)
        if (asked != visit.number) return null
        val refused = (step as? PasskeyStep.Stopped)?.result
        if (refused is PasskeyResult.Failed) return refused.failure
        open = open.copy(coding = null, unconfirmed = null)
        run(change) { started -> settle(change, passkeys.carryOn(step, session, window::shown), started) }
        return null
    }

    private suspend fun settle(
        change: PasskeyChange,
        result: PasskeyResult,
        started: Int,
    ) {
        when (result) {
            PasskeyResult.Done, PasskeyResult.Canceled, PasskeyResult.Obsolete -> {}

            PasskeyResult.CodeNeeded -> {
                sendCode(change, started)
            }

            PasskeyResult.CodeWorks -> {
                if (started == visit.number) open = open.copy(unconfirmed = change)
            }

            PasskeyResult.NotConfirmed, PasskeyResult.AlreadyAdded, is PasskeyResult.Failed -> {
                failed.send(started, result)
            }
        }
    }

    private suspend fun sendCode(
        change: PasskeyChange,
        started: Int,
    ) {
        val unsent = account.sendConfirmationCode(session, email)
        if (started != visit.number) return
        if (unsent != null) {
            return if (open.unconfirmed == null) failed.send(started, PasskeyResult.Failed(unsent)) else codeFailure.send(started, unsent)
        }
        code.reset()
        open = open.copy(coding = change)
    }

    private fun run(
        kind: PasskeyChange,
        block: suspend (started: Int) -> Unit,
    ) {
        if (running != null) return
        running = kind
        val started = visit.number
        change =
            viewModelScope.launch {
                try {
                    block(started)
                } finally {
                    running = null
                    if (started == visit.number) open = open.copy(deleting = null)
                }
            }
    }
}
