package com.zoonk.android.feature.people

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyGridScope
import androidx.compose.foundation.lazy.grid.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.InlineTextContent
import androidx.compose.foundation.text.appendInlineContent
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.contentType
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.Placeholder
import androidx.compose.ui.text.PlaceholderVerticalAlign
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.core.graphics.get
import com.zoonk.android.R
import com.zoonk.android.feature.brands.BrandMark
import com.zoonk.android.feature.brands.wide
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.CompanyMark
import com.zoonk.android.ui.components.LetterMark
import com.zoonk.android.ui.components.ReadingText
import com.zoonk.android.ui.components.WholeWordsText
import com.zoonk.android.ui.components.companyMarkSize
import com.zoonk.android.ui.components.markLetter
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.OwnPlace
import com.zoonk.api.models.ProfileBrand
import com.zoonk.api.models.ProfileDate
import com.zoonk.api.models.ProfilePlace
import com.zoonk.api.models.ProjectPicture
import java.util.UUID

/** Somewhere they worked or studied, as a page draws it: the learner's own and somebody else's alike. */
internal data class ShownPlace(
    val name: String,
    val brand: ProfileBrand?,
    val isSchool: Boolean,
    val roles: List<ShownRole>,
)

internal data class ShownRole(
    val id: UUID,
    val title: String,
    val line: String?,
    val started: ProfileDate?,
    val ended: ProfileDate?,
    val isCurrent: Boolean,
    val isConfirmed: Boolean,
    val projects: List<ProjectPicture>,
    /** Whether others see it; always so on somebody else's page. */
    val isShown: Boolean = true,
)

internal fun ProfilePlace.shown() =
    ShownPlace(
        name,
        brand,
        isSchool = kind == ProfilePlace.Kind.SCHOOL,
        roles.map { ShownRole(it.id, it.title, it.line, it.started, it.ended, it.isCurrent, it.isConfirmed, it.projects) },
    )

internal fun OwnPlace.shown() =
    ShownPlace(
        name,
        brand,
        isSchool = kind == OwnPlace.Kind.SCHOOL,
        roles.map { ShownRole(it.id, it.title, it.line, it.started, it.ended, it.isCurrent, it.isConfirmed, it.projects, it.isShown) },
    )

/**
 * Where someone worked, newest first, then where they studied, under a title of its own: in one line of time a degree
 * reads as one more job.
 */
internal fun LazyGridScope.places(
    places: List<ShownPlace>,
    navigate: (AppRoute) -> Unit,
    /** Between a place and what they did there; less where each role has room of its own to press. */
    roleGap: Dp = 4.dp,
    /** On one's own page: what adds one more to each part, as an item of the grid. */
    add: LazyGridScope.(isSchool: Boolean) -> Unit = {},
    role: @Composable ColumnScope.(ShownPlace, ShownRole) -> Unit,
) {
    val (schools, work) = places.partition { it.isSchool }
    timeline(work, navigate, roleGap, role)
    add(false)
    if (schools.isEmpty()) {
        add(true)
        return
    }
    wide(key = "education") {
        WholeWordsText(
            stringResource(R.string.people_education),
            MaterialTheme.typography.titleLarge,
            Modifier.padding(top = if (work.isEmpty()) 24.dp else 48.dp).semantics { heading() },
        )
    }
    timeline(schools, navigate, roleGap, role)
    add(true)
}

private fun LazyGridScope.timeline(
    places: List<ShownPlace>,
    navigate: (AppRoute) -> Unit,
    roleGap: Dp,
    role: @Composable ColumnScope.(ShownPlace, ShownRole) -> Unit,
) = itemsIndexed(
    places,
    key = { index, place -> "place-${place.roles.firstOrNull()?.id ?: index}" },
    span = { _, _ -> GridItemSpan(maxLineSpan) },
    contentType = { _, _ -> "place" },
) { index, place ->
    Row(
        Modifier.padding(top = if (index == 0) 24.dp else 32.dp).widthIn(max = FORM_WIDTH),
        horizontalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        PlaceMark(place)
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(roleGap)) {
            PlaceName(place) { navigate(AppRoute.Brand(it)) }
            Column(verticalArrangement = Arrangement.spacedBy(20.dp + roleGap)) {
                place.roles.forEach { each -> Column(verticalArrangement = Arrangement.spacedBy(12.dp)) { role(place, each) } }
            }
        }
    }
}

/** A linked company's own mark, or the first letter of the place's name. */
@Composable
private fun PlaceMark(place: ShownPlace) {
    val size = companyMarkSize(PLACE_MARK)
    val brand = place.brand
    if (brand == null) {
        LetterMark(
            markLetter(place.name),
            size,
            PLACE_LETTER_SHARE,
            MaterialTheme.colorScheme.onSurfaceVariant,
            MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold),
            Modifier.clip(RoundedCornerShape(size * PLACE_CORNER_SHARE)).background(MaterialTheme.colorScheme.surfaceContainerHigh),
        )
    } else {
        CompanyMark(brand.mark, size = size)
    }
}

internal val ProfileBrand.mark get() = BrandMark(name, logo, color)

@Composable
private fun PlaceName(
    place: ShownPlace,
    onBrand: (String) -> Unit,
) {
    val brand = place.brand
    Text(
        place.name,
        if (brand == null) {
            Modifier
        } else {
            Modifier.clip(RoundedCornerShape(ZoonkRadius.sm)).clickable(role = Role.Button) { onBrand(brand.slug) }
        },
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium),
    )
}

/** One job or course. Its years sit at the end, and go under a title too long to share its line. */
@Composable
internal fun RoleWords(
    role: ShownRole,
    company: String,
    modifier: Modifier = Modifier,
) = Column(modifier, verticalArrangement = Arrangement.spacedBy(2.dp)) {
    val years = role.years()
    FlowRow(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        RoleTitle(role, company, Modifier.alignByBaseline().padding(end = 12.dp))
        years?.let {
            Text(
                it,
                Modifier.alignByBaseline(),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.zoonkType.data.withTabularFigures(),
            )
        }
    }
    role.line?.let {
        ReadingText(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
    }
}

/** The check follows the title's last word, whichever line that's on. */
@Composable
private fun RoleTitle(
    role: ShownRole,
    company: String,
    modifier: Modifier,
) {
    val style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold)
    if (!role.isConfirmed) {
        Text(role.title, modifier.semantics { heading() }, style = style)
        return
    }
    val confirmed = stringResource(R.string.people_confirmed_by, company)
    Text(
        buildAnnotatedString {
            append(role.title)
            // Joined to the last word, so the check never starts a line alone.
            append(NO_BREAK_SPACE)
            appendInlineContent(CHECK, confirmed)
        },
        modifier.semantics { heading() },
        inlineContent =
            mapOf(
                CHECK to
                    InlineTextContent(Placeholder(CHECK_EM, CHECK_EM, PlaceholderVerticalAlign.TextCenter)) {
                        ConfirmedMark(confirmed, Modifier.fillMaxSize())
                    },
            ),
        style = style,
    )
}

/** What the check beside a job means, for TalkBack: a role nobody confirmed has none. */
@Composable
internal fun ConfirmedMark(
    label: String?,
    modifier: Modifier = Modifier,
) = Icon(
    painterResource(R.drawable.ic_verified_filled),
    contentDescription = label,
    modifier = modifier,
    tint = MaterialTheme.colorScheme.tertiary,
)

/** "2018 – 2022", "2022 – now", or null when nobody said when. */
@Composable
private fun ShownRole.years(): String? {
    val locale = currentLocale()
    val from = started?.year?.let { formatNumber(it.toDouble(), locale, grouping = false) }
    if (isCurrent) return from?.let { stringResource(R.string.people_now_years, it) }
    val to = ended?.year?.let { formatNumber(it.toDouble(), locale, grouping = false) }
    return listOfNotNull(from, to).distinct().joinToString(" – ").ifEmpty { null }
}

/** Up to three things someone made at a job, by their pictures. */
@Composable
internal fun RolePictures(
    projects: List<ProjectPicture>,
    onOpen: (ProjectPicture) -> Unit,
) {
    if (projects.isEmpty()) return
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        repeat(PICTURES_ACROSS) { index ->
            val project = projects.getOrNull(index)
            if (project == null) {
                Spacer(Modifier.weight(1f))
            } else {
                ProjectImage(
                    project.imageUrl,
                    Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(ZoonkRadius.lg))
                        .clickable(role = Role.Button) { onOpen(project) }
                        .semantics { contentDescription = project.title },
                )
            }
        }
    }
}

/** Main's `max-w-form`. */
internal val FORM_WIDTH = 640.dp

internal val PLACE_MARK = 48.dp
internal const val PLACE_CORNER_SHARE = 0.22f
private const val PLACE_LETTER_SHARE = 0.36f
private const val PICTURES_ACROSS = 3
private const val CHECK = "check"
private const val NO_BREAK_SPACE = "\u00A0"
private val CHECK_EM = 1.05.em
