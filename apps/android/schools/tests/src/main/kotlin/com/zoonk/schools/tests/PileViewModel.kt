package com.zoonk.schools.tests

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.Visit
import com.zoonk.schools.api.models.SeePileOutput
import com.zoonk.schools.api.models.SendTestSheetInput
import com.zoonk.schools.api.models.SendTestSheetInputAnswersInner
import com.zoonk.schools.data.SheetOnPhone
import com.zoonk.schools.data.TestsStore
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.util.Base64
import java.util.UUID
import kotlin.time.Clock

/** A sheet in the pile that isn't one of this test's. */
internal sealed interface Stranger {
    data class OtherTest(
        val className: String,
        val title: String,
    ) : Stranger

    data object NotInClass : Stranger

    data object UnknownTest : Stranger
}

/**
 * A pile of tests, page by page: whose each one is, what it says, and what a person still has to look at. Every page goes to the school
 * as soon as it's settled, and waits on this phone while there's no signal.
 */
class PileViewModel(
    private val store: TestsStore,
    private val assignmentId: String,
) : ViewModel() {
    val visit = Visit()

    internal var reader by mutableStateOf<PileReader?>(null)
        private set
    internal var book by mutableStateOf<PileBook?>(null)
        private set
    internal var shown by mutableStateOf<ShownRead?>(null)
        private set
    internal var stranger by mutableStateOf<Stranger?>(null)
        private set

    /** A page was just read, for the sound that says the next one can come. */
    internal val justRead = visit.outcome<ShownRead>()

    internal val noSheet = visit.outcome<ScannedFiles>()
    internal var isReadingFile by mutableStateOf(false)
        private set

    private var pile: SeePileOutput? = null
    private var strangerNumber: Long? = null
    private val turnedDown = mutableSetOf<String>()

    init {
        viewModelScope.launch {
            store.refused(assignmentId).collect { all ->
                val news = all.filter { (key) -> turnedDown.add(key) }
                if (news.isEmpty()) return@collect
                news.forEach { (_, sheet) -> book = book?.putBack(sheet) }
                // Somebody else may have read some of this pile, and whose sheet is whose changed with it.
                store.pile(assignmentId).refresh()
            }
        }
    }

    /** The pile as the phone kept it, then as the school has it. What was read meanwhile stays. */
    internal fun open(next: SeePileOutput) {
        if (next == pile) return
        pile = next
        val paper = PilePaper(next.with(store.listOnPhone(assignmentId)))
        book = book?.on(paper) ?: PileBook(paper)
        reader = PileReader(paper, ::toWebp)
    }

    internal fun onSeen(seen: Seen) {
        when (seen) {
            Seen.Nothing -> Unit
            is Seen.OtherTest -> meet(seen.number)
            is Seen.Sheet -> seen.settled?.let(::take)
        }
    }

    internal fun take(settled: Settled) = move { take(settled) }

    /** What a school's scanner made of the pile, a page after another. */
    internal fun read(files: ScannedFiles) {
        if (isReadingFile) return
        val reader = reader ?: return
        val started = visit.number
        isReadingFile = true
        viewModelScope.launch {
            var hasSheet = false
            files.forEachPage { page ->
                val settled = page?.let { withContext(Dispatchers.Default) { reader.readStill(it) } } ?: return@forEachPage
                hasSheet = true
                take(settled)
            }
            isReadingFile = false
            // A scanner takes the questions and the blank backs too, so only a file with no sheet at all is a mistake.
            if (!hasSheet) noSheet.send(started, files)
        }
    }

    internal fun onOwner(enrollmentId: String) = move { answerAsked { it.copy(enrollmentId = enrollmentId) } }

    internal fun onRow(
        number: Int,
        choice: Int?,
    ) = move { answerAsked { it.answer(number, choice) } }

    /** They were there and left it blank, which is an answer too. */
    internal fun onBlank() = move { answerAsked { it.copy(isBlank = false) } }

    /** Their student wasn't there. The page stays read, so it isn't asked about again while it's in sight. */
    internal fun onLeaveOut() = move { skipAsked() }

    /** Puts the page back on the pile, to be read again. */
    internal fun onForget() {
        onLeaveOut()
        reader?.readAgain()
    }

    private fun move(change: PileBook.() -> Step) {
        val pile = pile ?: return
        val step = book?.change() ?: return
        book = step.book
        strangerNumber = null
        stranger = Stranger.NotInClass.takeIf { step.isStranger }
        step.shown?.let {
            shown = it
            if (!it.isAgain) justRead.send(visit.number, it)
        }
        for (page in step.saved) store.send(page.toSend(assignmentId, pile), page.read.page, pile.className)
    }

    /** Says which test a sheet is from, asked once while it stays in sight. */
    private fun meet(number: Long) {
        val schoolId = pile?.schoolId ?: return
        if (strangerNumber == number) return
        strangerNumber = number
        viewModelScope.launch {
            val found =
                try {
                    store.findOther(schoolId, number)
                } catch (_: ApiException) {
                    null
                }
            // Another sheet may be in sight by now.
            if (strangerNumber == number) stranger = found?.let { Stranger.OtherTest(it.className, it.title) } ?: Stranger.UnknownTest
        }
    }
}

/** The page as the school takes it. Its marks are places, and only what was written is a picture. */
internal fun SettledPage.toSend(
    assignmentId: String,
    pile: SeePileOutput,
): SheetOnPhone {
    val rows = pile.layouts[read.variant].orEmpty()
    return SheetOnPhone(
        SendTestSheetInput(
            answers =
                layout.numbers.map { number ->
                    SendTestSheetInputAnswersInner(
                        choice = read.choices[number]?.toLong(),
                        id = UUID.randomUUID(),
                        questionId = UUID.fromString(rows[number - 1].questionId),
                    )
                },
            assignmentId = UUID.fromString(assignmentId),
            at = Clock.System.now(),
            by = UUID.fromString(pile.seenBy),
            enrollmentId = UUID.fromString(enrollmentId),
            sheet = read.sheet.toLong(),
        ),
        pictures =
            read.pictures
                .mapNotNull { (number, picture) -> picture?.let { rows[number - 1].questionId to Base64.getEncoder().encodeToString(it) } }
                .toMap(),
    )
}
