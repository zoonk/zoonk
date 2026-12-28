package com.zoonk.android.feature.people

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.perform
import com.zoonk.api.models.BlockedPeoplePeopleInner
import com.zoonk.api.models.FollowedPerson
import com.zoonk.api.models.PersonSummary
import com.zoonk.api.models.PersonTie
import com.zoonk.api.models.PublicPerson
import com.zoonk.api.models.PublicProject
import com.zoonk.api.models.PublicSkill
import com.zoonk.api.models.ReportInput
import java.util.UUID

/** Whose people a list is of. */
sealed interface PeopleList {
    val brandSlug: String

    /** Who works at a company, or only those its [words] find by their name or their job. */
    data class Company(
        override val brandSlug: String,
        val words: String = "",
    ) : PeopleList

    data class Product(
        override val brandSlug: String,
        val productSlug: String,
    ) : PeopleList

    /** Whom a company confirmed in the job. */
    data class Job(
        override val brandSlug: String,
        val openingSlug: String,
    ) : PeopleList
}

data class PeopleListPage(
    val people: List<PersonSummary>,
    /** Where the people after these start; null once all are here. */
    val nextCursor: String?,
)

/** A page, or one thing on it. */
data class ReportedPage(
    val username: String,
    val projectId: UUID? = null,
)

/** Other people's pages. A session leaves out whoever blocked the reader and whom they blocked. */
interface PersonApi {
    suspend fun person(
        session: AuthenticatedSession?,
        username: String,
    ): PublicPerson

    /** Whether the learner follows them, or the page is their own. */
    suspend fun tie(
        session: AuthenticatedSession,
        username: String,
    ): PersonTie

    suspend fun project(
        session: AuthenticatedSession?,
        username: String,
        projectId: UUID,
    ): PublicProject

    suspend fun skill(
        session: AuthenticatedSession?,
        username: String,
        skillId: UUID,
    ): PublicSkill

    suspend fun list(
        session: AuthenticatedSession?,
        list: PeopleList,
        cursor: String?,
    ): PeopleListPage

    suspend fun search(
        session: AuthenticatedSession?,
        words: String,
    ): List<PersonSummary>

    suspend fun follow(
        session: AuthenticatedSession,
        username: String,
        follows: Boolean,
    )

    suspend fun followed(session: AuthenticatedSession): List<FollowedPerson>

    suspend fun newsSeen(
        session: AuthenticatedSession,
        username: String,
    )

    suspend fun block(
        session: AuthenticatedSession,
        username: String,
        blocks: Boolean,
    )

    suspend fun blocked(session: AuthenticatedSession): List<BlockedPeoplePeopleInner>

    suspend fun report(
        session: AuthenticatedSession?,
        page: ReportedPage,
        input: ReportInput,
    )
}

class LivePersonApi(
    private val api: ApiClients,
) : PersonApi {
    private fun people(session: AuthenticatedSession?) = api.clients(session).people

    override suspend fun person(
        session: AuthenticatedSession?,
        username: String,
    ) = perform { people(session).getPerson(username) }

    override suspend fun tie(
        session: AuthenticatedSession,
        username: String,
    ) = perform { people(session).getPersonFollow(username) }

    override suspend fun project(
        session: AuthenticatedSession?,
        username: String,
        projectId: UUID,
    ) = perform { people(session).getPersonProject(username, projectId) }

    override suspend fun skill(
        session: AuthenticatedSession?,
        username: String,
        skillId: UUID,
    ) = perform { people(session).getPersonSkill(username, skillId) }

    override suspend fun list(
        session: AuthenticatedSession?,
        list: PeopleList,
        cursor: String?,
    ): PeopleListPage {
        val page =
            when (list) {
                is PeopleList.Company -> {
                    perform { people(session).listCompanyPeople(list.brandSlug, cursor, list.words.ifEmpty { null }) }
                }

                is PeopleList.Product -> {
                    perform { people(session).listProductPeople(list.brandSlug, list.productSlug, cursor) }
                }

                is PeopleList.Job -> {
                    return PeopleListPage(perform { people(session).listOpeningPeople(list.brandSlug, list.openingSlug) }.people, null)
                }
            }
        return PeopleListPage(page.data, page.pagination.nextCursor?.takeIf { page.pagination.hasMore })
    }

    override suspend fun search(
        session: AuthenticatedSession?,
        words: String,
    ) = perform { people(session).searchPeople(words, SEARCHED_PEOPLE) }.people

    override suspend fun follow(
        session: AuthenticatedSession,
        username: String,
        follows: Boolean,
    ) {
        perform { if (follows) people(session).followPerson(username) else people(session).unfollowPerson(username) }
    }

    override suspend fun followed(session: AuthenticatedSession) = perform { people(session).listFollowedPeople() }.people

    override suspend fun newsSeen(
        session: AuthenticatedSession,
        username: String,
    ) = perform<Unit> { people(session).createPersonNewsView(username) }

    override suspend fun block(
        session: AuthenticatedSession,
        username: String,
        blocks: Boolean,
    ) {
        perform { if (blocks) people(session).blockPerson(username) else people(session).unblockPerson(username) }
    }

    override suspend fun blocked(session: AuthenticatedSession) = perform { people(session).listBlockedPeople() }.people

    override suspend fun report(
        session: AuthenticatedSession?,
        page: ReportedPage,
        input: ReportInput,
    ) = perform<Unit> {
        val project = page.projectId
        if (project == null) {
            people(session).reportPerson(page.username, input)
        } else {
            people(session).reportPersonProject(page.username, project, input)
        }
    }

    private companion object {
        /** Enough to find the one someone means, over the courses the same words find. */
        const val SEARCHED_PEOPLE = 4L
    }
}

internal val Throwable.isNotFound: Boolean get() = (this as? ApiException)?.error == ApiError.NotFound
