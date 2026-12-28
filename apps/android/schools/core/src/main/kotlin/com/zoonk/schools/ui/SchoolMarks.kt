package com.zoonk.schools.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.feature.brands.BrandMark
import com.zoonk.android.ui.components.CompanyMark
import com.zoonk.android.ui.components.LetterMark
import com.zoonk.android.ui.components.Subject
import com.zoonk.android.ui.components.companyMarkSize
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.theme.zoonkType

/** Who a school is on a screen. */
@Immutable
data class ShownSchool(
    val name: String,
    val color: String?,
    val crestUrl: String?,
)

/** A school's own mark, or its initials on its color. [isNamed] says whose it is where no name is beside it. */
@Composable
fun SchoolCrest(
    school: ShownSchool,
    modifier: Modifier = Modifier,
    size: Dp = 28.dp,
    isNamed: Boolean = false,
) {
    val named = if (isNamed) Modifier.semantics { contentDescription = school.name } else Modifier
    Box(named) { CompanyMark(BrandMark(school.name, school.crestUrl, school.color), modifier, companyMarkSize(size)) }
}

@Composable
fun faceSize(): Dp = 32.dp * glyphScale()

/** A person as their initials, which keep to their circle at any text size. Their name is always beside it, so TalkBack hears nothing. */
@Composable
fun Face(
    initials: String,
    modifier: Modifier = Modifier,
    size: Dp = faceSize(),
    color: Color = MaterialTheme.colorScheme.surfaceContainerHigh,
    contentColor: Color = MaterialTheme.colorScheme.onSurface,
) {
    LetterMark(
        letter = initials,
        size = size,
        share = INITIALS_SHARE,
        color = contentColor,
        style = MaterialTheme.typography.labelMedium,
        modifier = modifier.background(color, CircleShape),
    )
}

private const val INITIALS_SHARE = 0.36f

/** A student in a list, after their number in the class where the school keeps its lists by it. */
@Composable
fun StudentName(
    name: String,
    number: Long?,
    modifier: Modifier = Modifier,
) = Row(modifier, Arrangement.spacedBy(8.dp)) {
    number?.let {
        Text(
            it.toString(),
            Modifier.alignByBaseline().widthIn(min = 16.dp * glyphScale()),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.zoonkType.data,
            textAlign = TextAlign.End,
        )
    }
    Text(name, Modifier.alignByBaseline())
}

/** The first letters of a person's first and last names. */
fun initialsOf(name: String): String {
    val words = name.trim().split(Regex("\\s+")).filter(String::isNotEmpty)
    return listOfNotNull(words.firstOrNull(), words.drop(1).lastOrNull())
        .joinToString("") { String(Character.toChars(it.codePointAt(0))) }
        .uppercase()
}

/** A place names its own subjects; these are the ones our colors know, and any other takes the plain one. */
fun schoolSubject(key: String?): Subject =
    when (key) {
        "art", "arts", "music" -> Subject.Arts
        "computing" -> Subject.Tech
        "english", "language", "portuguese" -> Subject.Languages
        "geography" -> Subject.Geography
        "history" -> Subject.History
        "math" -> Subject.Math
        "physical-education" -> Subject.Health
        "science" -> Subject.Science
        "social-studies" -> Subject.Society
        else -> Subject.General
    }

/** What a place calls something, in the reader's language, else the place's own, else English. */
fun Map<String, String>.readName(
    language: String,
    placeLanguages: List<String>,
): String =
    (listOf(language) + placeLanguages + "en").firstNotNullOfOrNull { this[it]?.takeIf(String::isNotEmpty) }
        ?: values.firstOrNull().orEmpty()

/** Whose school a page or a row is about, for a family with children in several and whoever also works at one. */
@Composable
fun SchoolLine(
    school: ShownSchool?,
    /** The child's class there. */
    className: String?,
    /** Under a row's title, as small as its other lines. */
    isInRow: Boolean = false,
) = Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
    school?.let { SchoolCrest(it, size = if (isInRow) 16.dp else 18.dp) }
    Text(
        factsLine(className, school?.name),
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = if (isInRow) MaterialTheme.typography.bodySmall else MaterialTheme.typography.bodyMedium,
    )
}
