package com.zoonk.android.feature.player

import androidx.compose.foundation.layout.RowScope
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.Stable
import com.zoonk.android.feature.player.engine.LessonPlayerState
import com.zoonk.android.feature.player.engine.LessonRefusal
import com.zoonk.android.feature.player.engine.LessonScreen
import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.steps.StepMenuItem
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.api.models.LibraryLessonCompletion

/** What an app adds around a lesson's own screens: the web's player takes the same as its slots. */
@Immutable
class LessonSlots(
    /** The saved lesson's end, in place of its screens. [unsaved] goes in its header. */
    val end: @Composable (finished: LessonPlayerState, result: LibraryLessonCompletion, unsaved: @Composable RowScope.() -> Unit) -> Unit,
    /** Why the lesson can't start. */
    val refused: @Composable (LessonRefusal) -> Unit,
    /** The way on from [refused]; null while there's only a wait. */
    val refusedBar: (LessonRefusal) -> (@Composable () -> Unit)?,
    val ownEnd: LessonEndSlot? = null,
    val helper: LessonHelper? = null,
    /** Before the "…" menu. */
    val header: (@Composable () -> Unit)? = null,
    val menu: LessonMenu = LessonMenu(),
    /** Right answers in a row, which a school neither counts nor rewards. */
    val showsStreak: Boolean = true,
    /** The lesson's end didn't save, more than once. */
    val onReportSaveFailure: () -> Unit = {},
)

/** An app's own rows in the lesson's "…" menu. */
@Immutable
class LessonMenu(
    val report: StepMenuItem? = null,
    val settings: StepMenuItem? = null,
    /** Last, under a line of its own, until the lesson is done. */
    val leave: StepMenuItem? = null,
)

/** A lesson that ends its own way, as a quick explanation does: its end once the lesson saves, and Done. */
class LessonEndSlot(
    val body: @Composable (LessonPlayerState) -> Unit,
    val done: () -> Unit,
)

/** Who can be asked inside a lesson, as a learner's buddy is. */
@Stable
interface LessonHelper {
    val canAsk: Boolean

    /** Whether "Explain it more simply" is one of its suggestions. */
    val saysSimpler: Boolean

    val look: BuddyLook?

    fun about(
        state: LessonPlayerState,
        screen: LessonScreen,
    ): LessonQuestion

    /** About an exercise put off in an earlier run, the lesson's screen [number]. */
    fun about(
        lessonId: String,
        step: LessonStep,
        number: Int,
    ): LessonQuestion

    /** Offered under a screen that's taking a while. */
    @Composable
    fun Offer(
        onAsk: () -> Unit,
        onDismiss: () -> Unit,
    )
}

/** What a [LessonHelper] is asked about: a screen, the learner's answer to it, or the whole lesson. */
@Stable
interface LessonQuestion {
    /** One conversation's, told apart from another's. */
    val thread: Any

    /** The bar's button. [nudged] draws the eye to it. */
    @Composable
    fun Button(
        nudged: Boolean,
        onClick: () -> Unit,
    )

    /** [first] is asked as it opens. Without [onDismiss] it stays beside the screen's text. */
    @Composable
    fun Conversation(
        first: FirstAsk?,
        onFirstTaken: () -> Unit,
        /** The text beside it already has "Explain it more simply". */
        asksSimplerBeside: Boolean,
        onDismiss: (() -> Unit)?,
    )
}

enum class FirstAsk {
    /** "Explain it more simply", taken from an offer. */
    OfferedSimpler,

    /** The same, asked by the learner. */
    Simpler,
}
