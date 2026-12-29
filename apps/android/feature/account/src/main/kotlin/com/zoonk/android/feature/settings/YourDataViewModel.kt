package com.zoonk.android.feature.settings

import android.net.Uri
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.Visit
import com.zoonk.android.feature.account.AccountDeletion
import com.zoonk.android.feature.account.AccountFailure
import com.zoonk.android.feature.account.AccountStore
import com.zoonk.android.feature.account.EmailCodeEntry
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.OutputStream

enum class DeletionStep { None, Confirm, Code, AppleNote, Deleted }

/**
 * Privacy's "Your data": the download and deleting the account, for the account [session] shows. [open] gives the
 * stream of a file the learner picked, from the application's content resolver, or null when it can't be opened.
 */
class YourDataViewModel(
    private val account: AccountStore,
    private val session: AuthenticatedSession,
    private val email: String,
    private val handle: SavedStateHandle,
    private val open: (Uri) -> OutputStream?,
) : ViewModel() {
    /** This visit to Privacy: a download that fails says so only on it. */
    val visit = Visit()

    private val exportFailure = visit.outcome<Unit>()

    var isExporting by mutableStateOf(false)
        private set

    /** The download didn't save, on this visit. */
    val exportFailed get() = exportFailure.value != null

    private var step by mutableStateOf(handle.get<DeletionStep>(DELETION_STEP) ?: DeletionStep.None)

    /** The dialog the learner is in, with its code, survives a reclaimed process; what a deletion answered doesn't. */
    var deletionStep: DeletionStep
        get() = step
        private set(value) {
            step = value
            handle[DELETION_STEP] = value.takeIf { it == DeletionStep.Confirm || it == DeletionStep.Code }
        }

    val code =
        EmailCodeEntry(
            handle,
            viewModelScope,
            send = { account.sendConfirmationCode(session, email) },
            check = ::tryToDelete,
        )
    private var isAsking by mutableStateOf(false)
    val isDeleting get() = isAsking || code.isBusy

    /** Why the deletion didn't go through before a code was asked for. */
    var deletionFailure by mutableStateOf<AccountFailure?>(null)
        private set

    /** Writes the download to the file the learner picked at [to]; it's written even after the page goes. */
    fun export(to: Uri) {
        if (isExporting) return
        isExporting = true
        exportFailure.clear()
        val started = visit.number
        viewModelScope.launch {
            try {
                val json = account.exportData()
                if (json == null || !withContext(Dispatchers.IO) { write(to, json) }) exportFailure.send(started, Unit)
            } finally {
                isExporting = false
            }
        }
    }

    fun askToDelete() {
        deletionFailure = null
        deletionStep = DeletionStep.Confirm
    }

    fun dismissDeletion() {
        if (isDeleting) return
        deletionStep = DeletionStep.None
        deletionFailure = null
        code.reset()
    }

    fun delete() {
        if (isDeleting) return
        if (deletionStep == DeletionStep.Code) return code.submit()
        isAsking = true
        deletionFailure = null
        viewModelScope.launch {
            try {
                deletionFailure = tryToDelete()
            } finally {
                isAsking = false
            }
        }
    }

    private suspend fun tryToDelete(typed: String? = null): AccountFailure? {
        when (val result = account.deleteAccount(session, email, typed)) {
            is AccountDeletion.Deleted -> {
                deletionStep = if (result.appleAuthorizationRevoked == false) DeletionStep.AppleNote else DeletionStep.Deleted
            }

            AccountDeletion.NeedsCode -> {
                deletionStep = DeletionStep.Code
                code.reset(unsent = account.sendConfirmationCode(session, email))
            }

            is AccountDeletion.Failed -> {
                return result.failure
            }

            AccountDeletion.Obsolete -> {
                deletionStep = DeletionStep.None
            }
        }
        return null
    }

    /** After the Apple note. */
    fun finish() {
        deletionStep = DeletionStep.Deleted
    }

    private fun write(
        to: Uri,
        json: String,
    ): Boolean =
        try {
            open(to)?.use { it.write(json.toByteArray()) } != null
        } catch (e: java.io.IOException) {
            false
        } catch (e: SecurityException) {
            false
        }

    private companion object {
        const val DELETION_STEP = "deletionStep"
    }
}
