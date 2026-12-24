package com.zoonk.schools.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.feature.brands.BrandMark
import com.zoonk.android.ui.components.CompanyMark
import com.zoonk.android.ui.components.Subject
import com.zoonk.android.ui.components.companyMarkSize
import com.zoonk.android.ui.components.glyphScale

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

/** A person as their initials. Their name is always beside it, so TalkBack hears nothing for it. */
@Composable
fun Face(
    initials: String,
    modifier: Modifier = Modifier,
    size: Dp = 32.dp,
    style: TextStyle = MaterialTheme.typography.labelMedium,
) {
    Box(
        modifier
            .size(size * glyphScale())
            .background(MaterialTheme.colorScheme.surfaceContainerHigh, CircleShape)
            .clearAndSetSemantics {},
        contentAlignment = Alignment.Center,
    ) { Text(initials, color = MaterialTheme.colorScheme.onSurface, style = style, maxLines = 1) }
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
