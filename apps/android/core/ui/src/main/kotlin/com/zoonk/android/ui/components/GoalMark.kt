package com.zoonk.android.ui.components

import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.brands.BrandMark
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.varietyName

/**
 * Main's `GoalMark`: a language goal's flag (`languageFlag`, as the API names it), or the goal's first
 * letter on a quiet tile. A goal started with a [company] wears that company's mark. All three grow with the title beside
 * them, as main's rem-sized marks do. Decorative: [goalSpokenName] says the country beside the goal's title.
 */
@Composable
fun GoalMark(
    title: String,
    languageFlag: String? = null,
    company: BrandMark? = null,
) {
    val size = companyMarkSize(MARK_SIZE)

    if (company != null) {
        CompanyMark(company, size = size, isTiny = true)
        return
    }

    val flag = languageFlag?.let(::flagEmoji)

    if (flag != null) {
        LetterMark(
            letter = flag,
            size = size,
            share = MARK_FLAG_SHARE,
            color = MaterialTheme.colorScheme.onSurface,
            style = MaterialTheme.typography.bodyMedium,
        )
        return
    }

    Surface(
        shape = MaterialTheme.shapes.extraSmall,
        color = MaterialTheme.colorScheme.surfaceContainerHighest,
        modifier = Modifier.size(size).clearAndSetSemantics {},
    ) {
        LetterMark(
            letter = markLetter(title),
            size = size,
            share = MARK_LETTER_SHARE,
            color = MaterialTheme.colorScheme.onSurface,
            style = MaterialTheme.typography.labelSmall,
        )
    }
}

private val MARK_SIZE = 20.dp

/**
 * What TalkBack reads for a goal: its title, then the country the learner chose ("Argentine Spanish,
 * Spanish (Argentina)") or whose plan it is, which its mark can't say; just the title without either.
 */
@Composable
fun goalSpokenName(
    title: String,
    targetLanguage: String?,
    targetRegion: String?,
    company: BrandMark? = null,
): String {
    if (company != null) return stringResource(R.string.goal_with_company, title, company.name)
    if (targetLanguage == null || targetRegion == null) return title
    return stringResource(R.string.goal_with_variety, title, varietyName(targetLanguage, targetRegion, currentLocale()))
}

/** A flag is wider than its font size, so this leaves it the whole box's width. */
private const val MARK_FLAG_SHARE = 0.7f

/** Main's `text-[0.625rem]` on its `size-4.5` tile. */
private const val MARK_LETTER_SHARE = 0.56f

/** A country's two letters as its flag; regions (`es-ct`, `arab`) have no standard emoji. */
fun flagEmoji(code: String): String? {
    if (code.length != 2 || !code.all { it.isLetter() }) return null
    return code.uppercase().map { Character.toChars(REGIONAL_INDICATOR_A + (it - 'A')).concatToString() }.joinToString("")
}

private const val REGIONAL_INDICATOR_A = 0x1F1E6
