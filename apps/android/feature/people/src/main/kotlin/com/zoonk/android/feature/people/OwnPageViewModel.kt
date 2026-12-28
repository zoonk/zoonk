package com.zoonk.android.feature.people

import androidx.compose.foundation.text.input.then
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.core.graphics.get
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.SavedStateHandleSaveableApi
import androidx.lifecycle.viewmodel.compose.saveable
import com.zoonk.android.R
import com.zoonk.android.data.GenerationFailure
import com.zoonk.android.data.GenerationFollower
import com.zoonk.android.data.GenerationKind
import com.zoonk.android.data.GenerationRun
import com.zoonk.android.data.GenerationSource
import com.zoonk.android.data.Visit
import com.zoonk.android.data.value
import com.zoonk.android.feature.onboarding.PickedFile
import com.zoonk.api.models.Generation
import com.zoonk.api.models.OwnPage
import com.zoonk.api.models.PageDetailsInput
import com.zoonk.api.models.PagePublicationInput
import com.zoonk.api.models.PageVisibilityInput
import java.time.LocalDate
import java.util.UUID
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.serialization.builtins.serializer
import kotlinx.serialization.decodeFromString
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

/** What's open over the learner's own page, and the saves its sheets wait for. */
@OptIn(SavedStateHandleSaveableApi::class)
internal class OwnPageViewModel(
    private val store: OwnPageStore,
    generations: GenerationSource,
    handle: SavedStateHandle,
) : ViewModel() {
    private var opened by handle.saveable(key = "sheet") { mutableStateOf<String?>(null) }

    val sheet: PageSheet? by derivedStateOf { opened?.let { Json.decodeFromString(PageSheet.serializer(), it) } }

    val visit = Visit()

    /** What didn't save where no sheet can say it: a switch in a list. */
    val refusal = visit.outcome<PageOutcome>()

    /** Said once the CV's reading ends or can't start. */
    val cvProblem = visit.outcome<CvProblem>()

    /** Why the open sheet's save didn't go through, shown over its action. */
    var problem by mutableStateOf<PageOutcome?>(null)
        private set

    /** The words others can't be shown, marked wherever they are in a field until they're changed. */
    var refusedWords by mutableStateOf<Set<String>>(emptySet())
        private set

    /** The rows whose words kept the page from going public. */
    var refusedIds by mutableStateOf<Set<String>>(emptySet())
        private set

    /** The save the open sheet waits for. */
    var saving by mutableStateOf<PageWork?>(null)
        private set

    /** What was chosen on this visit. Whoever comes back later sees only that it's being read. */
    var cvName by mutableStateOf<String?>(null)
        private set

    var isSendingCv by mutableStateOf(false)
        private set

    /** The run that reads the file; null once the page shows what it wrote. */
    var cvRun by mutableStateOf<String?>(null)
        private set

    private var endedCv: String? = null

    val cvFollower = GenerationFollower(GenerationKind.CvImport, viewModelScope, generations)

    fun open(sheet: PageSheet) {
        problem = null
        opened = Json.encodeToString(PageSheet.serializer(), sheet)
    }

    /** A save on its way keeps its sheet: what they typed is only there. */
    fun close() {
        if (saving != null) return
        problem = null
        opened = null
    }

    /**
     * Saves what the open sheet holds, which closes it, or goes on to [next]. [typed] is what its fields say: refused words
     * among them are marked there, and any other refusal is said over the action.
     */
    fun save(
        change: PageChange,
        typed: List<String?> = emptyList(),
        work: PageWork = PageWork.Save,
        next: PageSheet? = null,
        closes: Boolean = true,
        /** Runs once it saved, before the sheet closes; false keeps the sheet open on what it says. */
        then: (suspend () -> PageOutcome)? = null,
    ) {
        if (saving != null) return
        saving = work
        problem = null
        viewModelScope.launch {
            val saved = store.change(change)
            val outcome = if (saved == PageOutcome.Saved && then != null) then() else saved
            saving = null
            if (outcome == PageOutcome.Saved) {
                refusedWords = emptySet()
                if (next != null) open(next) else if (closes) close()
            } else {
                tell(outcome, typed)
            }
        }
    }

    private fun tell(
        outcome: PageOutcome,
        typed: List<String?>,
    ) {
        if (outcome is PageOutcome.Refused) {
            refusedWords = outcome.texts
            refusedIds = outcome.ids
            // The field says it.
            if (outcome.texts.any { it in typed }) return
        }
        problem = outcome
    }

    /** A switch or a row in a list, shown as it's pressed; [sheetSays] when a sheet is over the list. */
    fun change(
        change: PageChange,
        edit: PageEdit,
        typed: List<String?> = emptyList(),
        onRefused: () -> Unit = {},
    ) {
        val started = visit.number
        problem = null
        viewModelScope.launch {
            val outcome = store.change(change, edit)
            if (outcome == PageOutcome.Saved) return@launch
            if (outcome is PageOutcome.Refused) onRefused()
            if (opened != null) tell(outcome, typed) else refusal.send(started, outcome)
            if (outcome is PageOutcome.Refused) refusedWords = outcome.texts
        }
    }

    fun show(
        section: PageSection,
        id: UUID,
        isShown: Boolean,
        typed: List<String?> = emptyList(),
    ) = change(
        PageChange.Visibility(PageVisibilityInput(id = id, isShown = isShown, section = section.visibility)),
        showRow(section, id, isShown),
        typed,
    )

    fun showPhoto(isShown: Boolean) =
        change(
            PageChange.Details(PageDetailsInput(showsPhoto = isShown)),
            edit = { it.copy(photoState = if (isShown) OwnPage.PhotoState.SHOWN else OwnPage.PhotoState.HIDDEN) },
        )

    /** Goes public, or says what's in the way: the fields of a line or a contact, or the row. */
    fun publish(
        birthYear: Int?,
        birthMonth: Int?,
        language: String,
        onNeedsMonth: () -> Unit,
        onTooYoung: (kotlinx.datetime.LocalDate) -> Unit,
    ) {
        if (saving != null) return
        saving = PageWork.Save
        problem = null
        viewModelScope.launch {
            val input =
                PagePublicationInput(
                    language = PagePublicationInput.Language.entries.find { it.value == language } ?: PagePublicationInput.Language.EN,
                    birthMonth = birthMonth?.toLong(),
                    birthYear = birthYear?.toLong(),
                )
            val outcome = store.change(PageChange.Publish(input))
            saving = null
            when (outcome) {
                PageOutcome.Saved -> {
                    refusedIds = emptySet()
                    refusedWords = emptySet()
                    open(PageSheet.Share)
                }

                PageOutcome.NeedsMonth -> {
                    onNeedsMonth()
                }

                is PageOutcome.TooYoung -> {
                    onTooYoung(outcome.adultOn)
                }

                is PageOutcome.Refused -> {
                    refusedIds = outcome.ids
                    refusedWords = outcome.texts
                    // Neither has a row here, so it opens their fields; their name and username are changed elsewhere.
                    if (outcome.ids.any { it in TOP_WORDS }) open(PageSheet.Details)
                    if (outcome.ids.any { it in ACCOUNT_WORDS }) problem = outcome
                }

                else -> {
                    problem = outcome
                }
            }
        }
    }

    /** Fills the page from a file. */
    fun readCv(file: PickedFile) {
        if (isSendingCv) return
        opened = null
        cvName = file.name
        isSendingCv = true
        val started = visit.number
        viewModelScope.launch {
            val start = store.readCv(file)
            isSendingCv = false
            if (start is CvStart.Reading) {
                followCv(start.generationId)
            } else {
                cvName = null
                cvProblem.send(started, if (start == CvStart.Limited) CvProblem.Limited else CvProblem.Failed)
            }
        }
    }

    /** Leaving and coming back finds the reading going on. */
    fun followCv(generationId: String) {
        if (generationId == cvRun || generationId == endedCv) return
        cvRun = generationId
        cvFollower.follow(generationId)
        viewModelScope.launch {
            val run =
                cvFollower.run.first {
                    it.status == GenerationRun.Status.Ready || it.failure == GenerationFailure.Generation || cvRun != generationId
                }
            if (cvRun == generationId) endCv(generationId, foundNothing = run.failure != null)
        }
    }

    /** The page keeps the wait on screen until what was read is drawn under it. */
    private suspend fun endCv(
        generationId: String,
        foundNothing: Boolean,
    ) {
        store.page.refresh()
        endedCv = generationId
        cvRun = null
        cvName = null
        if (foundNothing) cvProblem.send(visit.number, CvProblem.Nothing)
    }

    fun askForReview(onAsked: () -> Unit) {
        if (saving != null) return
        saving = PageWork.Save
        val started = visit.number
        viewModelScope.launch {
            val isAsked = store.askForReview()
            saving = null
            if (isAsked) onAsked() else refusal.send(started, PageOutcome.Failed)
        }
    }

    private companion object {
        val TOP_WORDS = setOf("line", "contact")
        val ACCOUNT_WORDS = setOf("name", "username")
    }
}

/** Which of a sheet's buttons works. */
internal enum class PageWork { Save, Remove }

internal enum class CvProblem { Nothing, Limited, Failed }

/** What a refused change says, in the words of whatever was being changed. */
internal val PageOutcome.words: Int
    get() =
        when (this) {
            is PageOutcome.Refused -> R.string.people_words_refused_try
            PageOutcome.Full -> R.string.people_full
            PageOutcome.Limited -> R.string.people_limited
            PageOutcome.PictureRefused -> R.string.people_picture_refused
            PageOutcome.PictureUnreadable -> R.string.people_picture_unreadable
            else -> R.string.people_save_failed
        }
