package com.zoonk.schools.today

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import com.zoonk.schools.api.models.ListTodayOutputMeetingsInner
import com.zoonk.schools.data.HowItWent
import com.zoonk.schools.data.TodayStore
import com.zoonk.schools.data.refusal
import com.zoonk.schools.files.FileToSend
import com.zoonk.schools.files.PickedToSend
import com.zoonk.schools.files.ReadToSend
import kotlinx.coroutines.launch
import java.util.UUID

/** The web's `MOST_FILES`. */
internal const val MOST_PHOTOS = 10

/** A photo of the board, on this phone until the class is saved, so one with a child in it never leaves. */
internal class BoardPhoto(
    val file: FileToSend,
) {
    val id: UUID = UUID.randomUUID()
    var isSent = false

    /** The school may have it, even with no answer to say so, and it's taken out where the class was taught. */
    var hasLeft by mutableStateOf(false)
}

/** What a teacher says of the class that's ending. */
internal class HowItWentViewModel(
    private val store: TodayStore,
) : ViewModel() {
    val visit =
        Visit(onEnd = {
            hasFailed = false
            isUnusable = false
            photos = emptyList()
        })

    var isSaving by mutableStateOf(false)
        private set
    var hasFailed by mutableStateOf(false)
        private set
    var photos by mutableStateOf(emptyList<BoardPhoto>())
        private set

    /** The last photo couldn't be read, here or at the school. */
    var isUnusable by mutableStateOf(false)
        private set
    val saved = visit.outcome<Unit>()

    fun add(picked: List<PickedToSend>) {
        val started = visit.number
        isUnusable = false
        viewModelScope.launch {
            picked.forEach { one ->
                one.use { read ->
                    if (started != visit.number) return@use
                    if (read !is ReadToSend.Ready) {
                        isUnusable = true
                    } else {
                        take(read.file)
                    }
                }
            }
        }
    }

    internal fun take(file: FileToSend) {
        if (photos.size < MOST_PHOTOS) photos += BoardPhoto(file)
    }

    fun remove(photo: BoardPhoto) {
        if (!photo.hasLeft) photos -= photo
    }

    /** Said twice it's the same thing, so nothing is lost by sending it again. */
    fun save(
        meeting: ListTodayOutputMeetingsInner,
        how: HowItWent,
        note: String,
        sendsPhotos: Boolean,
    ) {
        if (isSaving) return
        val started = visit.number
        isSaving = true
        hasFailed = false
        isUnusable = false
        viewModelScope.launch {
            // Saying how it went takes the class off the page, so its photos go first.
            if (!sendsPhotos || sendPhotos(meeting, started)) {
                val result = store.sayHowItWent(meeting, how, note)
                hasFailed = result is MutationResult.Failed && started == visit.number
                if (result is MutationResult.Done) saved.send(started, Unit)
            }
            isSaving = false
        }
    }

    /** One after another. False when one of them still has to go. */
    private suspend fun sendPhotos(
        meeting: ListTodayOutputMeetingsInner,
        started: Int,
    ): Boolean {
        photos.filterNot { it.isSent }.forEach { photo ->
            // It may have been taken out while another was on its way. A closed sheet takes none out: its class is saved.
            if (started == visit.number && photo !in photos) return@forEach
            photo.hasLeft = true
            when (val sent = store.sendBoardPhoto(meeting, photo.id, photo.file)) {
                is MutationResult.Done -> {
                    photo.isSent = true
                }

                is MutationResult.Failed -> {
                    if (started != visit.number) return false
                    if (sent.refusal == null) {
                        hasFailed = true
                    } else {
                        photos -= photo
                        isUnusable = true
                    }
                    return false
                }

                MutationResult.Obsolete -> {
                    return false
                }
            }
        }
        return true
    }
}
