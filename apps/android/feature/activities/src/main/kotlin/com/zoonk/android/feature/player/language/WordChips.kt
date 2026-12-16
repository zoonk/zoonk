package com.zoonk.android.feature.player.language

import android.text.TextUtils
import android.view.View
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.sizeIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusDirection
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.intl.LocaleList
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.player.model.LessonAnswer
import com.zoonk.android.feature.player.steps.LocalPrimaryFocus
import com.zoonk.android.ui.components.AnswerResult
import com.zoonk.android.ui.components.LocalAnswerPick
import com.zoonk.android.ui.components.LocalRevealPage
import com.zoonk.android.ui.components.answerTone
import com.zoonk.android.ui.components.reservesRoom
import com.zoonk.android.ui.components.revealWhenShown
import com.zoonk.android.ui.theme.ProvideLayoutDirection
import com.zoonk.android.ui.theme.ZoonkRadius
import java.util.Locale

/**
 * A word to place or placed (main's `WORD_CHIP_CLASS`), in the answer tones once checked. A [hidden]
 * word keeps its place as an empty muted slot, so the others don't move and the learner sees where
 * it goes back to.
 */
@Composable
internal fun WordChip(
    word: String,
    romanization: String?,
    language: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    result: AnswerResult? = null,
    enabled: Boolean = true,
    hidden: Boolean = false,
    clickLabel: String? = null,
) {
    val tone = answerTone(picked = false, result = result)
    val shape = RoundedCornerShape(ZoonkRadius.md)
    val slot =
        if (hidden) {
            Modifier
                .clip(shape)
                .background(MaterialTheme.colorScheme.surfaceContainerHigh)
        } else {
            Modifier
                .clip(shape)
                .background(tone.container)
                .border(tone.border, shape)
                .clickable(enabled = enabled, role = Role.Button, onClickLabel = clickLabel, onClick = onClick)
        }

    Column(
        modifier =
            modifier
                .sizeIn(minWidth = 44.dp, minHeight = 44.dp)
                .then(slot)
                .padding(horizontal = 14.dp, vertical = 8.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Column(if (hidden) Modifier.reservesRoom() else Modifier, horizontalAlignment = Alignment.CenterHorizontally) {
            Text(targetText(word, language), style = MaterialTheme.typography.bodyLarge, fontWeight = FontWeight.Medium)
            Romanization(romanization)
        }
    }
}

/** Words in the language being learned, which TalkBack then reads in that language's voice. */
internal fun targetText(
    text: String,
    language: String,
) = buildAnnotatedString { withStyle(SpanStyle(localeList = LocaleList(language))) { append(text) } }

/**
 * Rows of words in the language being learned run in that language's direction, so a sentence in
 * Arabic or Hebrew reads right to left in an app that's left to right.
 */
@Composable
internal fun TargetDirection(
    language: String,
    content: @Composable () -> Unit,
) {
    val direction =
        if (TextUtils.getLayoutDirectionFromLocale(Locale.forLanguageTag(language)) == View.LAYOUT_DIRECTION_RTL) {
            LayoutDirection.Rtl
        } else {
            LayoutDirection.Ltr
        }
    ProvideLayoutDirection(direction, content)
}

/**
 * The words to build an answer from. A placed word keeps its place in the bank, empty, so the
 * others don't move under the learner's finger.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun WordBank(
    words: List<WordBankOption>,
    used: List<Boolean>,
    enabled: Boolean,
    language: String,
    focus: WordBankFocus,
    onPlace: (Int) -> Unit,
) {
    val label = stringResource(R.string.player_language_word_bank)
    val picks = LocalAnswerPick.current

    TargetDirection(language) {
        FlowRow(
            Modifier.semantics { contentDescription = label },
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            words.forEachIndexed { index, option ->
                WordChip(
                    word = option.tileWord ?: option.word,
                    romanization = option.romanization,
                    language = language,
                    onClick = {
                        picks()
                        onPlace(index)
                    },
                    modifier = with(focus) { Modifier.tile(index) }.alpha(if (!enabled && !used[index]) 0.5f else 1f),
                    enabled = enabled,
                    hidden = used[index],
                )
            }
        }
    }
}

/**
 * Main's word bank focus: a word placed or taken out with a keyboard would leave focus on the whole
 * screen, so the next Tab starts over at the top. A placed tile hands focus to the next tile left, else
 * the one before it, or to Check once the answer is complete or no tile is left; a word taken out hands it to the next
 * word in the answer, else the one before it, else the tile it went back to. A word pressed without
 * focus (a tap) leaves focus alone.
 */
@Stable
internal class WordBankFocus(
    private val primary: FocusRequester?,
) {
    private val tiles = mutableMapOf<Int, FocusRequester>()
    private val words = mutableMapOf<Int, FocusRequester>()
    private var focused: FocusRequester? = null
    var target by mutableStateOf<FocusRequester?>(null)

    fun Modifier.tile(index: Int) = follow(tiles.getOrPut(index, ::FocusRequester))

    fun Modifier.word(index: Int) = follow(words.getOrPut(index, ::FocusRequester))

    fun placed(
        index: Int,
        used: List<Boolean>,
        complete: Boolean,
    ) = moveTo(if (complete) primary else nearest(used.map { !it }, index)?.let { tiles[it] } ?: primary)

    fun removed(
        nextWord: Int?,
        usedBefore: List<Boolean>,
        usedAfter: List<Boolean>,
    ) = moveTo(
        nextWord?.let { words[it] } ?: usedBefore.indices.firstOrNull { usedBefore[it] && !usedAfter[it] }?.let { tiles[it] },
    )

    private fun Modifier.follow(requester: FocusRequester) =
        focusRequester(requester).onFocusChanged {
            if (it.isFocused) {
                focused = requester
            } else if (focused == requester) {
                focused = null
            }
        }

    private fun moveTo(requester: FocusRequester?) {
        if (focused != null) target = requester
    }
}

/** Check turns on only once the player has the answer, so a move to it waits for [answer]. */
@Composable
internal fun rememberWordBankFocus(answer: LessonAnswer?): WordBankFocus {
    val primary = LocalPrimaryFocus.current
    val focus = remember(primary) { WordBankFocus(primary) }

    LaunchedEffect(focus.target, answer) {
        if (focus.target?.requestFocus(FocusDirection.Enter) == true) focus.target = null
    }
    return focus
}

internal fun nearest(
    available: List<Boolean>,
    from: Int,
): Int? = (from + 1..available.lastIndex).firstOrNull { available[it] } ?: (from - 1 downTo 0).firstOrNull { available[it] }

@Composable
internal fun Modifier.revealAnswer(checked: Boolean): Modifier =
    if (checked) revealWhenShown(LocalRevealPage.current?.scroll?.viewportSize) else this

internal data class PlacedWord(
    val word: String,
    val bankIndex: Int?,
) {
    fun option(bank: List<WordBankOption>): WordBankOption? = bankIndex?.let(bank::getOrNull)?.takeIf { it.word == word }
}

internal fun restoreWords(
    bank: List<WordBankOption>,
    words: List<String>,
): List<PlacedWord> {
    val remaining = bank.indices.groupBy { bank[it].word }.mapValues { ArrayDeque(it.value) }
    return words.map { word -> PlacedWord(word, remaining[word]?.removeFirstOrNull()) }
}

internal fun usedTiles(
    words: List<WordBankOption>,
    placed: List<PlacedWord?>,
): List<Boolean> {
    val used = placed.mapNotNull { it?.bankIndex }.toSet()
    return words.indices.map(used::contains)
}

internal fun placedWordsSaver(bank: List<WordBankOption>) =
    listSaver<List<PlacedWord?>, String>(
        save = { words -> words.flatMap { listOf(it?.word ?: NONE, it?.bankIndex?.toString().orEmpty()) } },
        restore = { saved ->
            if (saved.size % 2 != 0) return@listSaver null
            saved
                .chunked(2)
                .map { (word, index) ->
                    if (word == NONE) null else PlacedWord(word, index.toIntOrNull())
                }.takeIf { slots -> slots.all { it == null || it.option(bank) != null } }
        },
    )

private const val NONE = "\u0000"
