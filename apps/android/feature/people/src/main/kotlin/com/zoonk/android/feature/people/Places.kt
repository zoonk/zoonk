package com.zoonk.android.feature.people

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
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
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalDensity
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
import com.zoonk.android.feature.brands.CARDS_FROM
import com.zoonk.android.feature.brands.MARK_GAP
import com.zoonk.android.feature.brands.wide
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.CompanyMark
import com.zoonk.android.ui.components.LetterMark
import com.zoonk.android.ui.components.ListRowChevron
import com.zoonk.android.ui.components.OnFirstLine
import com.zoonk.android.ui.components.ReadingText
import com.zoonk.android.ui.components.WholeWordsText
import com.zoonk.android.ui.components.companyMarkSize
import com.zoonk.android.ui.components.markLetter
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.withTabularFigures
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
 * Where someone worked, newest first, each company once over every job they had there. Then where they studied, under a
 * title of its own: in one line of time a degree reads as one more job.
 */
internal fun LazyGridScope.places(
    places: List<ShownPlace>,
    /** What each job has over and under it to press, out of the room between them. */
    pressRoom: Dp = 0.dp,
    /** On one's own page: what adds one more to each part. */
    add: (@Composable (isSchool: Boolean) -> Unit)? = null,
    role: @Composable ColumnScope.(ShownPlace, ShownRole, wordsStart: Dp) -> Unit,
) {
    val (schools, work) = places.partition { it.isSchool }
    val between = betweenPlaces(pressRoom)
    timeline(work, first = 24.dp, pressRoom, role)
    add?.let {
        wide(key = "add-job") {
            UnderPhoto { wordsStart ->
                FlowRow(
                    Modifier.padding(start = wordsStart, top = between - pressRoom),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    it(false)
                    if (schools.isEmpty()) it(true)
                }
            }
        }
    }
    if (schools.isEmpty()) return
    wide(key = "education") {
        WholeWordsText(
            stringResource(R.string.people_education),
            MaterialTheme.typography.titleLarge,
            Modifier
                .padding(
                    top =
                        when {
                            add != null -> 64.dp
                            work.isEmpty() -> 24.dp
                            else -> 40.dp
                        },
                ).semantics { heading() },
        )
    }
    timeline(schools, first = 20.dp, pressRoom, role)
    add?.let {
        wide(key = "add-school") {
            UnderPhoto { wordsStart -> Box(Modifier.padding(start = wordsStart, top = between - pressRoom)) { it(true) } }
        }
    }
}

/**
 * What's under a person's photo, told where the words beside it start: past the photo on a wide page, and at the page's
 * edge on a phone's, whose words are under it (`ProfileHeader`).
 */
@Composable
internal fun UnderPhoto(content: @Composable (wordsStart: Dp) -> Unit) =
    BoxWithConstraints { content(if (maxWidth < CARDS_FROM) 0.dp else companyMarkSize(WIDE_PHOTO) + MARK_GAP) }

private fun LazyGridScope.timeline(
    places: List<ShownPlace>,
    first: Dp,
    pressRoom: Dp,
    role: @Composable ColumnScope.(ShownPlace, ShownRole, wordsStart: Dp) -> Unit,
) = itemsIndexed(
    places.flatMap { place -> place.roles.map { place to it } },
    key = { _, (_, each) -> "role-${each.id}" },
    span = { _, _ -> GridItemSpan(maxLineSpan) },
    contentType = { _, _ -> "role" },
) { index, (place, each) ->
    val over =
        when {
            index == 0 -> first - pressRoom
            place.opensWith(each) -> betweenPlaces(pressRoom) - pressRoom * 2
            else -> if (pressRoom > 0.dp) 0.dp else 12.dp
        }
    UnderPhoto { wordsStart ->
        Column(
            Modifier.padding(top = over).widthIn(max = FORM_WIDTH),
            verticalArrangement = Arrangement.spacedBy(10.dp - pressRoom),
        ) { role(place, each, wordsStart) }
    }
}

/** Twice what's between two jobs at one place, or a job alone on its line belongs to neither. */
private fun betweenPlaces(pressRoom: Dp) = if (pressRoom > 0.dp) pressRoom * 4 else 28.dp

internal val ProfileBrand.mark get() = BrandMark(name, logo, color)

/** Whether [role] is the first of the jobs there, which the place's name is over. */
private fun ShownPlace.opensWith(role: ShownRole) = roles.first().id == role.id

/** A linked company's own mark, or the first letter of its name, as tall as the line. */
@Composable
private fun PlaceName(
    place: ShownPlace,
    modifier: Modifier,
    onBrand: ((String) -> Unit)?,
) {
    val brand = place.brand
    val opens =
        if (brand == null || onBrand == null) {
            Modifier
        } else {
            Modifier.clip(RoundedCornerShape(ZoonkRadius.sm)).clickable(role = Role.Button) { onBrand(brand.slug) }
        }
    Row(modifier.then(opens), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        OnFirstLine(MaterialTheme.typography.bodyMedium) {
            val size = companyMarkSize(PLACE_MARK)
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
                CompanyMark(brand.mark, size = size, isTiny = true)
            }
        }
        Text(
            place.name,
            Modifier.semantics { heading() },
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyMedium,
        )
    }
}

/**
 * One job or course, the first of them there under the place's name. Its years have the photo's column where there's one
 * ([wordsStart]), so its words start where the person's name does, and end the title's line where there isn't.
 */
@Composable
internal fun RoleWords(
    role: ShownRole,
    place: ShownPlace,
    wordsStart: Dp,
    modifier: Modifier = Modifier,
    /** Opens the place's page; null where the whole of it is pressed to change it. */
    onBrand: ((String) -> Unit)? = null,
) = Column(modifier, verticalArrangement = Arrangement.spacedBy(4.dp)) {
    val isWide = wordsStart > 0.dp
    if (place.opensWith(role)) {
        PlaceName(place, Modifier.padding(start = wordsStart).seen(place.roles.any { it.isShown }), onBrand)
    }
    Row(Modifier.seen(role.isShown)) {
        if (isWide) Box(Modifier.width(wordsStart).alignByBaseline()) { Years(role) }
        // A long title wraps beside the years. They go under it when large text leaves it too little room beside them.
        FlowRow(
            Modifier.weight(1f).alignByBaseline(),
            horizontalArrangement = Arrangement.spacedBy(12.dp, Alignment.End),
        ) {
            RoleTitle(role, place, Modifier.weight(1f).widthIn(min = titleRoom()).alignByBaseline())
            if (!isWide) Years(role, Modifier.alignByBaseline())
            if (onBrand == null) OnFirstLine(MaterialTheme.typography.titleMedium) { ListRowChevron() }
        }
    }
    role.line?.let {
        ReadingText(
            it,
            Modifier.padding(start = wordsStart).seen(role.isShown),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyMedium,
        )
    }
}

/** Main's `basis-36`: nine times the title's size, so it grows with the text. */
@Composable
private fun titleRoom(): Dp =
    with(LocalDensity.current) {
        MaterialTheme.typography.titleMedium.fontSize
            .toDp() * 9
    }

/** Faint on one's own page where others don't see it. */
internal fun Modifier.seen(isShown: Boolean) = alpha(if (isShown) 1f else HIDDEN_ALPHA)

@Composable
private fun Years(
    role: ShownRole,
    modifier: Modifier = Modifier,
) {
    val years = role.years() ?: return
    Text(
        years,
        modifier,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.typography.bodyMedium.withTabularFigures(),
    )
}

/** The check follows the title's last word, whichever line that's on. */
@Composable
private fun RoleTitle(
    role: ShownRole,
    place: ShownPlace,
    modifier: Modifier,
) {
    val style = MaterialTheme.typography.titleMedium
    if (!role.isConfirmed) {
        Text(
            role.title,
            modifier.semantics {
                heading()
                // Read out, a later job there is far from the place's name.
                if (!place.opensWith(role)) contentDescription = "${role.title}, ${place.name}"
            },
            style = style,
        )
        return
    }
    val confirmed = stringResource(R.string.people_confirmed_by, place.name)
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
    modifier: Modifier = Modifier,
    onOpen: (ProjectPicture) -> Unit,
) {
    if (projects.isEmpty()) return
    Row(modifier, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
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

private val PLACE_MARK = 20.dp
private const val PLACE_CORNER_SHARE = 0.22f

/** One letter, large enough to read at this size, as `CompanyMark`'s own. */
private const val PLACE_LETTER_SHARE = 0.66f
private const val PICTURES_ACROSS = 3
private const val CHECK = "check"
private const val NO_BREAK_SPACE = "\u00A0"
private val CHECK_EM = 1.05.em
