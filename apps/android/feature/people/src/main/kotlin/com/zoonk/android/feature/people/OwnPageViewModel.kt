package com.zoonk.android.feature.people

import android.net.Uri
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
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
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.Json
import java.util.UUID

/** What's open over the learner's own page, and the saves its sheets wait for. */
@OptIn(SavedStateHandleSaveableApi::class)
internal class OwnPageViewModel(
    private val store: OwnPageStore,
    generations: GenerationSource,
    handle: SavedStateHandle,
    private val readPicked: suspend (Uri) -> PickedFile,
) : ViewModel() {
    private var opened by handle.saveable(key = "sheets") { mutableStateOf("[]") }

    /** What's open, each over the one before it, which keeps what was typed there. */
    val sheets: List<PageSheet> by derivedStateOf { Json.decodeFromString(PAGE_SHEETS, opened) }

    val sheet: PageSheet? get() = sheets.lastOrNull()

    val visit = Visit(onEnd = ::leave)

    /** What didn't save where no sheet can say it: a switch in a list. */
    val refusal = visit.outcome<PageOutcome>()

    /** What was typed as an interest and didn't save, which comes back to its field. */
    val unsavedInterest = visit.outcome<String>()

    /** Zoonk has their request to look again at the page. */
    val reviewAsked = visit.outcome<Unit>()

    /** Said once the CV's reading ends or can't start. */
    val cvProblem = visit.outcome<CvProblem>()

    /** Why the open sheet's save didn't go through, shown over its action. */
    var problem by mutableStateOf<PageOutcome?>(null)
        private set

    /** The words others can't be shown, marked wherever they are in a field until they're changed. */
    var refusedWords by mutableStateOf<Set<String>>(emptySet())
        private set

    /** Why each row's last change didn't save, or what keeps it from being public, said on the row until it's changed again. */
    var rowProblems by mutableStateOf<Map<String, PageOutcome>>(emptyMap())
        private set

    /** The year they gave is the one that alone doesn't say whether they're 18. */
    var asksMonth by handle.saveable(key = "asksMonth") { mutableStateOf(false) }
        private set

    /** The day they may publish from, once a year kept the page private. */
    var adultOn by handle.saveable(key = "adultOn") { mutableStateOf<String?>(null) }
        private set

    /** The save the open sheet waits for. */
    var saving by mutableStateOf<PageWork?>(null)
        private set

    /** Publish was pressed, and what they switched just before is still on its way. */
    private var isWaitingToPublish by mutableStateOf(false)
    private var publishing: Job? = null

    val isPublishing get() = isWaitingToPublish || saving != null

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
        rowProblems = emptyMap()
        show(listOf(sheet))
    }

    /** Over the open sheet, which is back once this one closes. */
    fun openOver(sheet: PageSheet) {
        if (sheet !in sheets) show(sheets + sheet)
    }

    /** A save on its way keeps its sheet: what they typed is only there. */
    fun close() {
        if (saving != null) return
        stopWaiting()
        show(sheets.dropLast(1))
    }

    private fun show(sheets: List<PageSheet>) {
        problem = null
        opened = Json.encodeToString(PAGE_SHEETS, sheets)
    }

    private fun stopWaiting() {
        if (!isWaitingToPublish) return
        publishing?.cancel()
        isWaitingToPublish = false
    }

    private fun leave() {
        stopWaiting()
        problem = null
        rowProblems = emptyMap()
    }

    /**
     * Saves what the open sheet holds, which closes it. [typed] is what its fields say: refused words among them are marked
     * there, and any other refusal is said over the action.
     */
    fun save(
        change: PageChange,
        typed: List<String?> = emptyList(),
        work: PageWork = PageWork.Save,
        closes: Boolean = true,
        /** Goes once the first saved, for the project it saved, and keeps the sheet open on what it says. */
        picture: Uri? = null,
    ) = send(typed, work, closes) {
        val saved = store.change(change)
        if (saved == PageOutcome.Saved && picture != null && change is PageChange.Project) {
            store.change(PageChange.Picture(readPicked(picture), change.id))
        } else {
            saved
        }
    }

    fun savePhoto(picture: Uri) = send(closes = false) { store.change(PageChange.Picture(readPicked(picture))) }

    private fun send(
        typed: List<String?> = emptyList(),
        work: PageWork = PageWork.Save,
        closes: Boolean,
        change: suspend () -> PageOutcome,
    ) {
        if (saving != null) return
        val started = visit.number
        val asker = sheet
        saving = work
        problem = null
        viewModelScope.launch {
            val outcome = change()
            saving = null
            if (outcome == PageOutcome.Saved) {
                refusedWords = emptySet()
                rowProblems = emptyMap()
                if (closes) show(sheets.filter { it != asker })
            } else if (started == visit.number) {
                tell(outcome, typed)
            }
        }
    }

    private fun tell(
        outcome: PageOutcome,
        typed: List<String?>,
        row: String? = null,
    ) {
        if (outcome is PageOutcome.Refused) {
            refusedWords = outcome.texts
            // The field says it.
            if (outcome.texts.any { it in typed }) return
        }
        if (row != null) rowProblems += row to outcome else problem = outcome
    }

    /** A switch or a row in a list, shown as it's pressed. A sheet says on its [row] what didn't save; a list has a snackbar. */
    fun change(
        change: PageChange,
        edit: PageEdit,
        typed: List<String?> = emptyList(),
        row: String? = null,
    ) {
        val started = visit.number
        val asker = sheet
        if (row == null) problem = null else rowProblems -= row
        viewModelScope.launch {
            val outcome = store.change(change, edit)
            if (outcome == PageOutcome.Saved) {
                if (row != null) rowProblems -= row
                return@launch
            }
            if (started != visit.number) return@launch
            if (change is PageChange.Interest && change.input.title in typed) unsavedInterest.send(started, change.input.title)
            if (asker != null && asker in sheets) tell(outcome, typed, row) else refusal.send(started, outcome)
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
        row = id.toString(),
    )

    fun showPhoto(isShown: Boolean) =
        change(
            PageChange.Details(PageDetailsInput(showsPhoto = isShown)),
            edit = { it.copy(photoState = if (isShown) OwnPage.PhotoState.SHOWN else OwnPage.PhotoState.HIDDEN) },
            row = PageRow.PHOTO,
        )

    /** Hidden, their city stays theirs. */
    fun showPlace(
        isShown: Boolean,
        typed: List<String?> = emptyList(),
    ) = change(
        PageChange.Details(PageDetailsInput(showsPlace = isShown)),
        edit = { it.copy(showsPlace = isShown) },
        typed,
        row = PageRow.PLACE,
    )

    /**
     * Goes public once every switch pressed before it saved, or says what's in the way: the fields of a line or a contact, or
     * the row. One that didn't save is on again, so nothing goes public until they press again.
     */
    fun publish(
        birthYear: Int?,
        birthMonth: Int?,
        language: String,
    ) {
        if (isPublishing) return
        val started = visit.number
        isWaitingToPublish = true
        problem = null
        publishing =
            viewModelScope.launch {
                val areSaved = store.untilSaved()
                isWaitingToPublish = false
                if (!areSaved) {
                    problem = PageOutcome.Failed
                    return@launch
                }
                saving = PageWork.Save
                val input =
                    PagePublicationInput(
                        language = PagePublicationInput.Language.entries.find { it.value == language } ?: PagePublicationInput.Language.EN,
                        birthMonth = birthMonth?.toLong(),
                        birthYear = birthYear?.toLong(),
                    )
                val sent = store.change(PageChange.Publish(input))
                // An answer lost on its way back may have published it all the same.
                if (sent == PageOutcome.Failed) store.page.refresh()
                val isPublic =
                    store.page.state.value.value
                        ?.state == OwnPage.State.PUBLIC
                val outcome = if (sent == PageOutcome.Failed && isPublic) PageOutcome.Saved else sent
                saving = null
                when {
                    started == visit.number -> published(outcome)
                    outcome == PageOutcome.Saved -> show(emptyList())
                }
            }
    }

    private fun published(outcome: PageOutcome) {
        when (outcome) {
            PageOutcome.Saved -> {
                refusedWords = emptySet()
                open(PageSheet.Share)
            }

            PageOutcome.NeedsMonth -> {
                asksMonth = true
            }

            is PageOutcome.TooYoung -> {
                adultOn = outcome.adultOn.toString()
            }

            is PageOutcome.Refused -> {
                rowProblems = outcome.ids.associateWith { outcome }
                refusedWords = outcome.texts
                // Neither has a row here, so it opens their fields; their name and username are changed elsewhere.
                if (outcome.ids.any { it in TOP_WORDS }) openOver(PageSheet.Details)
                if (outcome.ids.any { it in ACCOUNT_WORDS }) problem = outcome
            }

            else -> {
                problem = outcome
            }
        }
    }

    /** Fills the page from a file. */
    fun readCv(picked: Uri) {
        if (isSendingCv) return
        show(emptyList())
        isSendingCv = true
        val started = visit.number
        viewModelScope.launch {
            val file = readPicked(picked)
            cvName = file.name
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
            if (cvRun == generationId) endCv(generationId, run.cvProblem())
        }
    }

    /** The page keeps the wait on screen until what was read is drawn under it. */
    private suspend fun endCv(
        generationId: String,
        problem: CvProblem?,
    ) {
        store.page.refresh()
        endedCv = generationId
        cvRun = null
        cvName = null
        problem?.let { cvProblem.send(visit.number, it) }
    }

    fun askForReview() {
        if (saving != null) return
        saving = PageWork.Save
        val started = visit.number
        viewModelScope.launch {
            val isAsked = store.askForReview()
            saving = null
            if (isAsked) reviewAsked.send(started, Unit) else refusal.send(started, PageOutcome.Failed)
        }
    }

    private companion object {
        val TOP_WORDS = setOf("line", "contact")
        val ACCOUNT_WORDS = setOf("name", "username")
        val PAGE_SHEETS = ListSerializer(PageSheet.serializer())
    }
}

/** What a row that isn't in a list goes by. The API names the city so among refused words. */
internal object PageRow {
    const val BELT = "belt"
    const val PHOTO = "photo"
    const val PLACE = "place"
    const val SEARCH = "search"
}

/** Which of a sheet's buttons works. */
internal enum class PageWork { Save, Remove }

internal enum class CvProblem { Nothing, Limited, Failed }

/** One read to its end with nothing in it says so; any other failure is ours. */
private fun GenerationRun.cvProblem(): CvProblem? =
    when {
        failure == null -> null
        failureReason == "contentValidationFailed" -> CvProblem.Nothing
        else -> CvProblem.Failed
    }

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

/** The same on the row it's about. */
internal val PageOutcome.rowWords: Int
    get() = if (this is PageOutcome.Refused) R.string.people_words_refused else words
