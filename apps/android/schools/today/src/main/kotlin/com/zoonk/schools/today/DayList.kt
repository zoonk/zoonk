package com.zoonk.schools.today

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.SelectionChip
import com.zoonk.schools.ui.CoverGround
import com.zoonk.schools.ui.Doors
import com.zoonk.schools.ui.PictureKind
import com.zoonk.schools.ui.SchoolCover
import java.text.Normalizer
import java.util.Locale
import com.zoonk.android.R as ZoonkR

/** As many as somebody goes through at once. With more, they look for one by its name. */
private const val EASY_TO_SEE = 12

internal class DayListWords(
    val find: String,
    /** The ones that need something. */
    val needs: @Composable (Int) -> String,
    val nothing: String,
)

/** A day by school or by class, one row for each: a long one is searched, or cut to the ones that need something. */
@Composable
internal fun <T> ColumnScope.DayList(
    items: List<T>,
    /** What each is found by. */
    nameOf: (T) -> String,
    hasNeed: (T) -> Boolean,
    words: DayListWords,
    cards: Boolean = false,
    row: @Composable (T) -> Unit,
) {
    val typed = rememberTextFieldState()
    var onlyNeeds by rememberSaveable { mutableStateOf(false) }
    val needs = items.filter(hasNeed)
    // With nothing left to look at there's no way back from an empty list but the whole one.
    val isCut = onlyNeeds && needs.isNotEmpty()
    val asked = typed.text.toString().toSearched()
    val shown = (if (isCut) needs else items).filter { asked in nameOf(it).toSearched() }

    if (items.size > EASY_TO_SEE) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            OutlinedTextField(
                typed,
                Modifier.weight(1f),
                placeholder = { Text(words.find) },
                leadingIcon = { MarkIcon(ZoonkR.drawable.ic_search) },
            )
            if (needs.isNotEmpty()) {
                val label = words.needs(needs.size)
                SelectionChip(
                    needs.size.toString(),
                    selected = isCut,
                    onClick = { onlyNeeds = !isCut },
                    modifier = Modifier.semantics { contentDescription = label },
                    trailingIcon = { MarkIcon(ZoonkR.drawable.ic_warning) },
                )
            }
        }
    }
    if (shown.isEmpty()) {
        SchoolCover(words.nothing, PictureKind.Unknown, ground = CoverGround.Calm)
    } else if (cards) {
        Doors { for (item in shown) row(item) }
    } else {
        FlowRow(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
            for (item in shown) row(item)
        }
    }
}

private val ACCENTS = Regex("\\p{Mn}+")

/** "sao joao" for "São João", for both sides of a search. */
private fun String.toSearched(): String =
    Normalizer
        .normalize(this, Normalizer.Form.NFD)
        .replace(ACCENTS, "")
        .lowercase(Locale.ROOT)
        .trim()
