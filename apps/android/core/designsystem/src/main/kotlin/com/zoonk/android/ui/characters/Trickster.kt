package com.zoonk.android.ui.characters

import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import com.zoonk.android.ui.theme.ZoonkMotion

typealias TricksterActorState = ActorState<TricksterExpression, TricksterAct>

internal val TricksterActing =
    CharacterActs(
        act = TricksterActs::act,
        blink = TricksterAct.Blink,
        openEyes = TricksterExpression.entries.toSet(),
        expressions = TricksterExpression.entries,
    )

@Composable
fun rememberTricksterActorState(): TricksterActorState = rememberActorState(TricksterActing)

/** The Trickster, still: in marks, rows and the roadmap; [face] crops to his face, for icon sizes. */
@Composable
fun Trickster(
    modifier: Modifier = Modifier,
    expression: TricksterExpression = TricksterExpression.Sly,
    label: String? = null,
    face: Boolean = false,
) {
    val drawing = remember(face) { TricksterDrawing(faceOnly = face) }
    CharacterStill(drawing, expression, label, modifier)
}

/**
 * A challenge's Trickster behind his shield. [cracks] are the marks the learner's right answers left
 * on it ([shieldCracks]). A decided duel draws how it ended: [beaten], the shield in two halves at
 * his feet; [won], whole in front of him. `reacts` on its intro and result plays that ending (smug
 * when undecided) a beat in, drawn still where the moment doesn't play (`CelebrationScope`). In a
 * duel, `state.play(act, event)` reacts to each verdict.
 */
@Composable
fun TricksterArt(
    modifier: Modifier = Modifier,
    beaten: Boolean = false,
    won: Boolean = false,
    reacts: Boolean = false,
    cracks: Int = 0,
    state: TricksterActorState = rememberTricksterActorState(),
    label: String? = null,
    /** What he does at once when he [reacts], in place of the ending's beat (a duel's answer: a flinch or a smug look). */
    act: TricksterAct? = null,
) {
    val drawing = remember(cracks) { TricksterDrawing(cracks) }
    val shown =
        act ?: when {
            beaten -> TricksterAct.Defeat
            won -> TricksterAct.Triumph
            else -> TricksterAct.Smug
        }
    val expression =
        when {
            reacts -> TricksterExpression.Sly
            beaten -> TricksterExpression.Defeated
            won -> TricksterExpression.Smug
            else -> TricksterExpression.Sly
        }

    val reaction = ActReaction(shown, if (act == null) ZoonkMotion.BEAT_MILLIS else 0).takeIf { reacts }
    CharacterActor(drawing, expression, reaction, state, label, modifier)
}

/** One mark once a right answer lands, the second from half the pass mark on; the last one breaks it. */
fun shieldCracks(
    right: Int,
    passMark: Int,
): Int =
    when {
        right <= 0 || passMark <= 0 -> 0
        right * 2 >= passMark -> 2
        else -> 1
    }
