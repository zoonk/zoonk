package com.zoonk.android.feature.people

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import kotlinx.coroutines.launch

/** Following and blocking one person. Nobody is told who follows them, so there's nothing to agree to. */
class PersonTiesViewModel(
    private val username: String,
    private val people: PeopleStore,
) : ViewModel() {
    val visit = Visit()

    /** A follow or a block that didn't save on this visit. */
    val failed = visit.outcome<Unit>()

    /** What was pressed, shown until it's saved. */
    var follows by mutableStateOf<Boolean?>(null)
        private set

    var isBlocking by mutableStateOf(false)
        private set

    fun follow(follows: Boolean) {
        if (this.follows != null) return
        this.follows = follows
        val started = visit.number
        viewModelScope.launch {
            val result = people.follow(username, follows)
            this@PersonTiesViewModel.follows = null
            if (result is MutationResult.Failed) failed.send(started, Unit)
        }
    }

    /** The page shows it once it's saved: it's read again, and says who was blocked. */
    fun block() = block(true)

    fun unblock() = block(false)

    private fun block(blocks: Boolean) {
        if (isBlocking) return
        isBlocking = true
        val started = visit.number
        viewModelScope.launch {
            val result = people.block(username, blocks)
            isBlocking = false
            if (result is MutationResult.Failed) failed.send(started, Unit)
        }
    }
}
