package com.zoonk.schools.classes.paths

import androidx.annotation.StringRes
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.zoonk.android.data.DraftHandle
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import com.zoonk.android.data.value
import com.zoonk.schools.R
import com.zoonk.schools.api.models.AskForStopsInput
import com.zoonk.schools.api.models.FoundStop
import com.zoonk.schools.api.models.PathRow
import com.zoonk.schools.api.models.PathStudent
import com.zoonk.schools.data.PathsAsked
import com.zoonk.schools.data.PathsStore
import com.zoonk.schools.data.SavedKey
import com.zoonk.schools.data.refusal
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import com.zoonk.android.R as ZoonkR

/** [students] got a path, and with [isAll] nobody else on the page is to get one. */
internal data class JustGiven(
    val students: Int,
    val isAll: Boolean,
)

/** The paths about to be given. Nothing a teacher changes here is given until they press for all of them. */
internal class PathsViewModel(
    private val asked: PathsAsked,
    private val store: PathsStore,
    private val draft: DraftHandle<PathChanges>?,
    handle: SavedStateHandle,
) : ViewModel() {
    val visit = Visit()
    val proposed = store.toGive(asked)
    val given = visit.outcome<JustGiven>()

    /** Why it didn't get through, in a teacher's words. */
    val failed = visit.outcome<Int>()

    /** The sheet of one row. */
    val changing = visit.opening(onEnd = { hasNotFound = false })
    val swapped = changing.outcome<Unit>()

    /** What the teacher changed, which outlives the page: they look at it again once the rest is made. Null until it's read. */
    var changes by mutableStateOf<PathChanges?>(null)
        private set
    var isGiving by mutableStateOf(false)
        private set
    var isAsking by mutableStateOf(false)
        private set

    /** Whether the paths to another skill are on their way, and whether they never came. */
    var isFinding by mutableStateOf(false)
        private set
    var hasNotFound by mutableStateOf(false)
        private set

    private val tried = SavedKey(handle)

    init {
        viewModelScope.launch {
            changes = draft?.value?.first() ?: PathChanges()
            proposed.state.collect { state ->
                state.value?.let { read -> keep { it.onlyOf(read.rows.flatMap(PathRow::studentKeys).toSet()) } }
            }
        }
    }

    private inline fun keep(change: (PathChanges) -> PathChanges) {
        val now = changes ?: return
        val next = change(now)
        if (next == now) return
        changes = next
        draft?.saveDebounced(next)
    }

    /** Gives its students nothing. */
    fun leaveOut(row: PathRow) = keep { it.leaveOut(row) }

    fun putBack(row: PathRow) = keep { it.putBack(row) }

    fun takeOut(
        row: PathRow,
        stop: FoundStop,
    ) = keep { it.setStops(row, row.stops - stop) }

    fun add(
        row: PathRow,
        stop: FoundStop,
    ) = keep { it.setStops(row, row.stops + stop) }

    /** Gives one of its students a path apart from the others'. */
    fun setApart(
        row: PathRow,
        student: PathStudent,
    ) = keep { it.setApart(row, student) }

    /** The same students, for another skill. */
    fun pick(
        row: PathRow,
        skillId: String,
    ) {
        if (isFinding) return
        val started = changing.number
        val wanted = PathsAsked(asked.classId, row.classSubjectId, row.students.map { it.personId }, skillId)
        isFinding = true
        hasNotFound = false
        viewModelScope.launch {
            val found = store.toGive(wanted)
            found.refresh()
            isFinding = false
            if (started != changing.number) return@launch
            if (found.state.value.value
                    ?.rows
                    .isNullOrEmpty()
            ) {
                hasNotFound = true
            } else {
                keep { it.pick(row, wanted) }
                swapped.send(started, Unit)
            }
        }
    }

    /** Has what these rows are missing written. */
    fun make(rows: List<PathRow>) {
        if (isAsking) return
        val started = visit.number
        isAsking = true
        viewModelScope.launch {
            val result = store.make(AskForStopsInput(rows.listMissing()))
            if (result is MutationResult.Failed) failed.send(started, result.words()) else look()
            isAsking = false
        }
    }

    /** What's being written shows up by itself. */
    suspend fun look() {
        proposed.refresh()
        for (one in changes?.picked.orEmpty()) store.toGive(one).refresh()
    }

    /** Gives the rows that have everything. The same ones, sent again after a lost answer, are the same paths. */
    fun give(rows: List<PathRow>) {
        val ready = rows.filter { it.isReady }
        if (isGiving || ready.isEmpty()) return
        val started = visit.number
        val paths = ready.toGive(asked.classId)
        isGiving = true
        viewModelScope.launch {
            when (val result = store.give(paths, tried.of(paths))) {
                is MutationResult.Done -> {
                    tried.forget()
                    forget(ready)
                    given.send(started, JustGiven(result.value.givenTo.size, isAll = ready.size == rows.size))
                }

                is MutationResult.Failed -> {
                    failed.send(started, result.words())
                    if (result.refusal != null) look()
                }

                MutationResult.Obsolete -> {}
            }
            isGiving = false
        }
    }

    /** They have a path now. Only on the phone: here the rows stay as they were given until they're read again. */
    private fun forget(given: List<PathRow>) {
        val now = changes ?: return
        draft?.saveDebounced(now.onlyOf(now.byStudent.keys - given.flatMap(PathRow::studentKeys).toSet()))
    }

    fun flush() {
        viewModelScope.launch { draft?.flush() }
    }
}

/** Why a path couldn't be given or changed. */
@StringRes
internal fun MutationResult.Failed.words(): Int =
    when (refusal) {
        "nobody" -> R.string.school_path_nobody
        "notThere" -> R.string.school_path_not_there
        "pathFull" -> R.string.school_path_full
        "tooOldForThem" -> R.string.school_path_too_old
        "yearClosed" -> R.string.school_path_year_closed
        else -> ZoonkR.string.suggestion_save_failed
    }
