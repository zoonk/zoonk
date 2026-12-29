package com.zoonk.android.feature.people

import com.zoonk.api.models.OwnPage
import java.util.UUID

/** A change as the screen shows it before it's saved. */
typealias PageEdit = (OwnPage) -> OwnPage

private fun <T> List<T>.change(
    id: UUID,
    idOf: (T) -> UUID,
    change: (T) -> T,
): List<T> = map { if (idOf(it) == id) change(it) else it }

fun showRow(
    section: PageSection,
    id: UUID,
    isShown: Boolean,
): PageEdit =
    { page ->
        when (section) {
            PageSection.Interests -> {
                page.copy(interests = page.interests.change(id, { it.id }) { it.copy(isShown = isShown) })
            }

            PageSection.Links -> {
                page.copy(links = page.links.change(id, { it.id }) { it.copy(isShown = isShown) })
            }

            PageSection.Projects -> {
                page.copy(projects = page.projects.change(id, { it.id }) { it.copy(isShown = isShown) })
            }

            PageSection.Roles -> {
                page.copy(
                    experience =
                        page.experience.map { place ->
                            place.copy(roles = place.roles.change(id, { it.id }) { it.copy(isShown = isShown) })
                        },
                )
            }

            PageSection.Skills -> {
                page.copy(skills = page.skills.change(id, { it.id }) { it.copy(isShown = isShown) })
            }
        }
    }

/** [ids] as they go now; anything added meanwhile stays after them. */
fun orderRows(
    section: PageSection,
    ids: List<UUID>,
): PageEdit {
    val places = ids.withIndex().associate { (index, id) -> id to index }

    fun <T> List<T>.ordered(idOf: (T) -> UUID) = sortedBy { places[idOf(it)] ?: ids.size }
    return { page ->
        when (section) {
            PageSection.Interests -> page.copy(interests = page.interests.ordered { it.id })
            PageSection.Projects -> page.copy(projects = page.projects.ordered { it.id })
            PageSection.Skills -> page.copy(skills = page.skills.ordered { it.id })
            PageSection.Links, PageSection.Roles -> page
        }
    }
}
