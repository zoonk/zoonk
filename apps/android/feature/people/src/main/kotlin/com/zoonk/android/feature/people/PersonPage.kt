package com.zoonk.android.feature.people

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.Saver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.role
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.withLink
import androidx.compose.ui.unit.coerceAtLeast
import androidx.compose.ui.unit.dp
import androidx.core.net.toUri
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.feature.brands.FACT_ICON
import com.zoonk.android.feature.brands.FACT_ROOM
import com.zoonk.android.feature.brands.FactLink
import com.zoonk.android.feature.brands.FollowButton
import com.zoonk.android.feature.brands.ProfileHeader
import com.zoonk.android.feature.brands.ProfilePage
import com.zoonk.android.feature.brands.WebsiteFact
import com.zoonk.android.feature.social.SocialNetwork
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.PersonTab
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.Belt
import com.zoonk.android.ui.components.BeltMark
import com.zoonk.android.ui.components.CountTab
import com.zoonk.android.ui.components.LinkText
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.api.models.ProfileBelt
import com.zoonk.api.models.ProfileHeadline
import com.zoonk.api.models.PublicPerson
import kotlinx.coroutines.flow.drop
import java.util.UUID

/** Somebody else's page, as they show it: who they are, then a tab for each kind of thing on it. */
@Composable
internal fun PersonPage(
    somebody: PersonAtAddress.Somebody,
    app: AppContainer,
    navigator: AppNavigator,
    opensOn: PersonTab? = null,
    opensSkill: UUID? = null,
) {
    val person = somebody.person
    val username = person.username
    val ties = viewModel(key = "ties-$username") { PersonTiesViewModel(username, app.people) }
    VisitOf(ties.visit)
    ActOn(ties.failed) { app.snackbars.show(R.string.people_save_failed) }

    val tabs = person.tabs()
    var open by rememberSaveable { mutableStateOf(opensOn) }
    // One with nothing in it isn't there, so its address leads to the first that is.
    val tab = open?.takeIf { it in tabs } ?: tabs.firstOrNull()
    var kind by rememberSaveable { mutableStateOf<InterestKind?>(null) }
    var skill by rememberSaveable(stateSaver = UUID_SAVER) { mutableStateOf(opensSkill) }

    ProfilePage(
        name = person.name,
        tabs = tabs.map { CountTab(it.label()) },
        tab = tabs.indexOf(tab).coerceAtLeast(0),
        onTab = { open = tabs[it] },
        onBack = { navigator.back() },
        follow = {
            PersonFollow(person.name, somebody.isFollowing, ties) { navigator.open(AppRoute.Login) }
        },
        menu = { PersonMenu(PersonTarget(username, person.name), canBlock = somebody.isFollowing != null, ties, app) },
        header = { PersonHeader(person, navigator::open) },
        columns = { if (tab == PersonTab.Projects) projectColumns(it) else 1 },
    ) { width ->
        when (tab) {
            PersonTab.Experience -> {
                places(person.experience.map { it.shown() }) { place, role, wordsStart ->
                    RoleWords(role, place, wordsStart) { navigator.open(AppRoute.Brand(it)) }
                    RolePictures(role.projects, Modifier.padding(start = wordsStart)) {
                        navigator.open(AppRoute.PersonProject(username, it.id.toString()))
                    }
                }
            }

            PersonTab.Projects -> {
                projects(person.projects.map { it.shown() }, across = projectColumns(width)) {
                    navigator.open(AppRoute.PersonProject(username, it.id.toString()))
                }
            }

            PersonTab.Skills -> {
                skills(person.skills) { skill = it.id }
            }

            PersonTab.Interests -> {
                interests(person.interests, kind, onKind = { kind = it }, navigator::open)
            }

            null -> {}
        }
    }

    skill?.let { id ->
        SkillSheet(PersonItem(username, id), person.skills.firstOrNull { it.id == id }?.facts, app, navigator) { skill = null }
    }
}

/** Experience first, as people share themselves, and never an empty one: it would say what somebody lacks. */
private fun PublicPerson.tabs(): List<PersonTab> =
    PersonTab.entries.filter {
        when (it) {
            PersonTab.Experience -> experience
            PersonTab.Projects -> projects
            PersonTab.Skills -> skills
            PersonTab.Interests -> interests
        }.isNotEmpty()
    }

@Composable
internal fun PersonTab.label(): String =
    stringResource(
        when (this) {
            PersonTab.Experience -> R.string.people_tab_experience
            PersonTab.Projects -> R.string.people_tab_projects
            PersonTab.Skills -> R.string.people_tab_skills
            PersonTab.Interests -> R.string.people_tab_interests
        },
    )

@Composable
private fun PersonHeader(
    person: PublicPerson,
    navigate: (AppRoute) -> Unit,
) {
    val place = person.place
    val belt = person.belt
    val site = person.addresses.site
    val links = person.links.map { it.url }.filter { site == null || it.removeSuffix("/") != site.url.removeSuffix("/") }
    ProfileHeader(
        name = person.name,
        mark = { PersonPhoto(person.name, person.photoUrl, it) },
        line = person.line,
        headline = person.now?.let { now -> { PersonHeadline(now, onBrand = { navigate(AppRoute.Brand(it)) }) } },
        wideMark = WIDE_PHOTO,
        facts =
            if (place == null && belt == null && site == null && links.isEmpty()) {
                null
            } else {
                {
                    place?.let { PlainFact(it) }
                    belt?.let { BeltFact(it) }
                    // How to reach them is there.
                    site?.let { WebsiteFact(it.url, it.label) }
                    PersonLinks(links)
                }
            },
    )
}

/** Main's `PersonHeadline`: what someone does now, and where, whose page the place opens. */
@Composable
internal fun PersonHeadline(
    now: ProfileHeadline,
    /** Null inside something that's pressed itself. */
    onBrand: ((String) -> Unit)? = null,
    style: TextStyle = MaterialTheme.typography.bodyLarge,
    color: Color = MaterialTheme.colorScheme.onSurface,
) {
    val sentence = stringResource(R.string.people_headline, now.title, now.placeName)
    val brand = now.brand?.takeIf { onBrand != null }
    val at = sentence.lastIndexOf(now.placeName)
    LinkText(
        buildAnnotatedString {
            if (brand == null || at < 0) {
                append(sentence)
            } else {
                append(sentence.take(at))
                withLink(LinkAnnotation.Clickable("brand") { onBrand?.invoke(brand.slug) }) { append(now.placeName) }
                append(sentence.drop(at + now.placeName.length))
            }
        },
        color = color,
        style = style,
    )
}

/** Words among the facts under a name, as tall as the ones that open something, so a row of them lines up. */
@Composable
internal fun PlainFact(
    words: String,
    icon: Int? = null,
) = Row(
    Modifier.padding(vertical = FACT_ROOM),
    horizontalArrangement = Arrangement.spacedBy(6.dp),
    verticalAlignment = Alignment.CenterVertically,
) {
    icon?.let { MarkIcon(it, size = FACT_ICON) }
    Text(words)
}

/** A belt and the level on it, "Green 14"; null for a color newer than the build. */
@Composable
internal fun beltName(belt: ProfileBelt): String? {
    val words = BELTS[belt.color]?.second ?: return null
    return stringResource(words, formatNumber(belt.level.toDouble(), currentLocale()))
}

@Composable
internal fun BeltFact(belt: ProfileBelt) {
    val name = beltName(belt) ?: return
    Row(
        Modifier.padding(vertical = FACT_ROOM),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        BELTS[belt.color]?.let { (color) -> BeltMark(color, Modifier.width(BELT_WIDTH * glyphScale())) }
        Text(name)
    }
}

private val BELTS =
    mapOf(
        ProfileBelt.Color.WHITE to (Belt.White to R.string.people_belt_white),
        ProfileBelt.Color.YELLOW to (Belt.Yellow to R.string.people_belt_yellow),
        ProfileBelt.Color.ORANGE to (Belt.Orange to R.string.people_belt_orange),
        ProfileBelt.Color.GREEN to (Belt.Green to R.string.people_belt_green),
        ProfileBelt.Color.BLUE to (Belt.Blue to R.string.people_belt_blue),
        ProfileBelt.Color.PURPLE to (Belt.Purple to R.string.people_belt_purple),
        ProfileBelt.Color.BROWN to (Belt.Brown to R.string.people_belt_brown),
        ProfileBelt.Color.RED to (Belt.Red to R.string.people_belt_red),
        ProfileBelt.Color.GRAY to (Belt.Gray to R.string.people_belt_gray),
        ProfileBelt.Color.BLACK to (Belt.Black to R.string.people_belt_black),
    )

/** Someone's own addresses, each its network's mark or a globe: one block, so it moves to the next line whole. */
@Composable
internal fun PersonLinks(links: List<String>) {
    if (links.isEmpty()) return
    FlowRow(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
        links.forEach { url ->
            FactLink(url, linkName(url)) { MarkIcon(linkIcon(url), size = FACT_ICON) }
        }
    }
}

/** The network an address is on, or its site for any other. */
internal fun linkName(url: String): String =
    SocialNetwork.of(url)?.label ?: url
        .toUri()
        .host
        ?.removePrefix("www.") ?: url

internal fun linkIcon(url: String): Int = SocialNetwork.of(url)?.icon ?: R.drawable.ic_language

/** Filled until pressed, since it's the one thing a page's bar asks for. */
@Composable
private fun PersonFollow(
    name: String,
    /** Null for a visitor, who logs in first. */
    isFollowing: Boolean?,
    ties: PersonTiesViewModel,
    onLogIn: () -> Unit,
) {
    val follows = ties.follows ?: isFollowing ?: false
    FollowButton(name, follows, busy = false) { if (isFollowing == null) onLogIn() else ties.follow(!follows) }
}

internal val UUID_SAVER =
    Saver<UUID?, String>(save = { it?.toString().orEmpty() }, restore = { it.ifEmpty { null }?.let(UUID::fromString) })

/** Main's `sm:size-24`. */
internal val WIDE_PHOTO = 96.dp
private val BELT_WIDTH = 20.dp
