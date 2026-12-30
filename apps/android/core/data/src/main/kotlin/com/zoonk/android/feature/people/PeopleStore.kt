package com.zoonk.android.feature.people

import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.KeyedResources
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Resource
import com.zoonk.android.data.SessionSource
import com.zoonk.android.data.appendNext
import com.zoonk.api.models.BlockedPeoplePeopleInner
import com.zoonk.api.models.FollowedPerson
import com.zoonk.api.models.PersonSummary
import com.zoonk.api.models.PublicPerson
import com.zoonk.api.models.PublicProject
import com.zoonk.api.models.PublicSkill
import com.zoonk.api.models.ReportInput
import kotlinx.coroutines.CancellationException
import java.util.UUID

/** Whose page an address is, to the reader. */
sealed interface PersonAtAddress {
    data object Own : PersonAtAddress

    data class Somebody(
        val person: PublicPerson,
        /** Null for a visitor, who logs in first. */
        val isFollowing: Boolean?,
    ) : PersonAtAddress

    /** The learner blocked them, so this is where they find that out and undo it. */
    data class Blocked(
        val username: String,
        val name: String,
    ) : PersonAtAddress
}

data class PersonItem(
    val username: String,
    val id: UUID,
)

/** Other people's pages, whom the learner follows and whom they blocked. */
class PeopleStore(
    private val api: PersonApi,
    private val cache: AppCache,
    private val sessions: SessionSource,
) {
    val person: KeyedResources<String, PersonAtAddress> =
        cache.keyed(Audience.Viewer, setOf(DataDomain.People)) { session, username -> read(session, username) }

    val project: KeyedResources<PersonItem, PublicProject> =
        cache.keyed(Audience.Viewer, setOf(DataDomain.People)) { session, item -> api.project(session, item.username, item.id) }

    val skill: KeyedResources<PersonItem, PublicSkill> =
        cache.keyed(Audience.Viewer, setOf(DataDomain.People)) { session, item -> api.skill(session, item.username, item.id) }

    val list: KeyedResources<PeopleList, PeopleListPage> =
        cache.keyed(Audience.Viewer, setOf(DataDomain.People), isEmpty = { it.people.isEmpty() }) { session, list ->
            api.list(session, list, cursor = null)
        }

    val search: KeyedResources<String, List<PersonSummary>> =
        cache.keyed(Audience.Viewer, setOf(DataDomain.People), isEmpty = { it.isEmpty() }) { session, words -> api.search(session, words) }

    /** The newest news first. */
    val followed: Resource<List<FollowedPerson>> =
        cache.resource(
            Audience.SignedIn,
            setOf(DataDomain.People),
            isEmpty = { it.isEmpty() },
        ) { session -> session?.let { api.followed(it) } }

    val blocked: Resource<List<BlockedPeoplePeopleInner>> =
        cache.resource(
            Audience.SignedIn,
            setOf(DataDomain.People),
            isEmpty = { it.isEmpty() },
        ) { session -> session?.let { api.blocked(it) } }

    private suspend fun read(
        session: AuthenticatedSession?,
        username: String,
    ): PersonAtAddress {
        session ?: return PersonAtAddress.Somebody(api.person(null, username), isFollowing = null)
        val tie =
            try {
                api.tie(session, username)
            } catch (e: Exception) {
                if (!e.isNotFound) throw e
                // Their page is gone for whoever blocked them too.
                api.blocked(session).firstOrNull { it.username == username }?.let { return PersonAtAddress.Blocked(it.username, it.name) }
                // A name they left, as on a printed code, answers with the one they go by now.
                val moved = api.person(session, username).username
                return if (moved == username) throw e else read(session, moved)
            }
        return if (tie.isOwn) PersonAtAddress.Own else PersonAtAddress.Somebody(api.person(session, username), tie.following)
    }

    /** Adds the people after those read of [list], as [appendNext] does. */
    suspend fun more(list: PeopleList): Boolean =
        this.list[list].appendNext(
            cursor = { it.nextCursor },
            read = { session, cursor -> api.list(session, list, cursor) },
            append = { shown, next -> PeopleListPage((shown.people + next.people).distinctBy { it.username }, next.nextCursor) },
        )

    suspend fun follow(
        username: String,
        follows: Boolean,
    ): MutationResult<Unit> =
        cache.save {
            val result = cache.mutate { api.follow(it, username, follows) }
            if (result is MutationResult.Done) {
                person.update({ it == username }) { page ->
                    if (page is PersonAtAddress.Somebody) page.copy(isFollowing = follows) else page
                }
                followed.invalidate()
            }
            result
        }

    /** They opened what's new on someone's page. One that doesn't save only leaves its dot, so nothing says so. */
    suspend fun openNews(username: String) {
        cache.save {
            val result = cache.mutate(shows = null) { api.newsSeen(it, username) }
            if (result is MutationResult.Done) {
                followed.update { people -> people.map { if (it.username == username) it.copy(isNew = false) else it } }
            }
        }
    }

    /** Both stop seeing each other everywhere, so every list of people is read again. */
    suspend fun block(
        username: String,
        blocks: Boolean,
    ): MutationResult<Unit> = cache.mutate(invalidating = setOf(DataDomain.People)) { api.block(it, username, blocks) }

    /** Works signed out too, so whoever finds a page about themselves can say so. */
    suspend fun report(
        page: ReportedPage,
        input: ReportInput,
    ): Boolean =
        cache.save {
            try {
                api.report(sessions.current, page, input)
                true
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                false
            }
        }
}
