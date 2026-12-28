package com.zoonk.android.feature.people

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.perform
import com.zoonk.android.feature.onboarding.PickedFile
import com.zoonk.android.feature.onboarding.shrunkPhoto
import com.zoonk.android.feature.onboarding.uploadPathname
import com.zoonk.android.feature.onboarding.uploadPrivateFile
import com.zoonk.api.apis.PeopleApi
import com.zoonk.api.models.InterestSuggestion
import com.zoonk.api.models.NewPageInterest
import com.zoonk.api.models.NewPageLink
import com.zoonk.api.models.NewPageProject
import com.zoonk.api.models.NewPageRole
import com.zoonk.api.models.NewPageSkill
import com.zoonk.api.models.OwnPage
import com.zoonk.api.models.OwnPageChange
import com.zoonk.api.models.OwnShare
import com.zoonk.api.models.PageDetailsInput
import com.zoonk.api.models.PageImportInput
import com.zoonk.api.models.PageInterestInput
import com.zoonk.api.models.PageMission
import com.zoonk.api.models.PageOrderInput
import com.zoonk.api.models.PagePictureInput
import com.zoonk.api.models.PageProjectInput
import com.zoonk.api.models.PagePublicationInput
import com.zoonk.api.models.PageReviewRequestInput
import com.zoonk.api.models.PageRoleInput
import com.zoonk.api.models.PageSkillInput
import com.zoonk.api.models.PageVisibilityInput
import com.zoonk.api.models.UploadTokenRequestPayload
import com.zoonk.api.models.WorkEmailInput
import com.zoonk.api.models.WorkEmailProofInput
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.util.UUID

/** The lists of things on a page, as the API names them. */
enum class PageSection(
    val visibility: PageVisibilityInput.Section,
    /** Null for jobs, which go by their dates. */
    val order: PageOrderInput.Section?,
) {
    Interests(PageVisibilityInput.Section.INTERESTS, PageOrderInput.Section.INTERESTS),
    Links(PageVisibilityInput.Section.LINKS, PageOrderInput.Section.LINKS),
    Projects(PageVisibilityInput.Section.PROJECTS, PageOrderInput.Section.PROJECTS),
    Roles(PageVisibilityInput.Section.ROLES, null),
    Skills(PageVisibilityInput.Section.SKILLS, PageOrderInput.Section.SKILLS),
}

/** One change to the learner's own page. Something new comes under an id the app made, so sending it twice adds it once. */
sealed interface PageChange {
    data class Details(
        val input: PageDetailsInput,
    ) : PageChange

    data class Role(
        val id: UUID,
        val isNew: Boolean,
        val input: PageRoleInput,
    ) : PageChange

    data class Project(
        val id: UUID,
        val isNew: Boolean,
        val input: PageProjectInput,
    ) : PageChange

    /** [name] is null for a skill they learned here, whose name isn't theirs to change. */
    data class Skill(
        val id: UUID,
        val isNew: Boolean,
        val name: String?,
        val projectIds: List<UUID>,
        val roleIds: List<UUID>,
    ) : PageChange

    data class Interest(
        val id: UUID,
        val isNew: Boolean,
        val input: PageInterestInput,
    ) : PageChange

    data class NewLink(
        val input: NewPageLink,
    ) : PageChange

    data class Visibility(
        val input: PageVisibilityInput,
    ) : PageChange

    data class Order(
        val section: PageOrderInput.Section,
        val ids: List<UUID>,
    ) : PageChange

    data class Remove(
        val id: UUID,
        val section: PageSection,
    ) : PageChange

    data class Publish(
        val input: PagePublicationInput,
    ) : PageChange

    data object Unpublish : PageChange

    /** Their photo without [projectId]; null [file] takes the picture off. */
    data class Picture(
        val file: PickedFile?,
        val projectId: UUID? = null,
    ) : PageChange

    data class Proof(
        val roleId: UUID,
        val input: WorkEmailProofInput,
    ) : PageChange
}

interface OwnPageApi {
    suspend fun page(session: AuthenticatedSession): OwnPage

    suspend fun change(
        session: AuthenticatedSession,
        change: PageChange,
    ): OwnPageChange

    /** What someone holds up or sends for others to open their page. */
    suspend fun share(session: AuthenticatedSession): OwnShare

    suspend fun interestSuggestions(session: AuthenticatedSession): List<InterestSuggestion>

    /** What's left to fill, for someone without a study goal. */
    suspend fun mission(session: AuthenticatedSession): PageMission?

    suspend fun skipMission(session: AuthenticatedSession)

    /** Starts reading a CV; the id of the run that fills the page. */
    suspend fun importCv(
        session: AuthenticatedSession,
        file: PickedFile,
    ): String

    /** Sends a code to a work address; its id goes with the code. */
    suspend fun askWorkCode(
        session: AuthenticatedSession,
        roleId: UUID,
        email: String,
    ): UUID

    suspend fun askForReview(session: AuthenticatedSession)
}

/** On a public page the words and the pictures are checked before they're saved, which takes a while. */
class LiveOwnPageApi(
    private val api: ApiClients,
) : OwnPageApi {
    private fun people(session: AuthenticatedSession) = api.clients(session).people

    private fun writing(session: AuthenticatedSession) = api.streamingClients(session).people

    override suspend fun page(session: AuthenticatedSession) = perform { people(session).getOwnPage() }

    override suspend fun change(
        session: AuthenticatedSession,
        change: PageChange,
    ): OwnPageChange {
        val people = writing(session)
        val picture = (change as? PageChange.Picture)?.file?.let { PagePictureInput(upload(session, photo(it))) }
        return perform {
            when (change) {
                is PageChange.Details -> {
                    people.updateOwnPage(change.input)
                }

                is PageChange.Role -> {
                    if (change.isNew) people.addPageRole(change.asNew()) else people.savePageRole(change.id, change.input)
                }

                is PageChange.Project -> {
                    if (change.isNew) {
                        people.addPageProject(
                            change.asNew(),
                        )
                    } else {
                        people.savePageProject(change.id, change.input)
                    }
                }

                is PageChange.Skill -> {
                    if (change.isNew) {
                        people.addPageSkill(
                            change.asNew(),
                        )
                    } else {
                        people.savePageSkill(change.id, change.input())
                    }
                }

                is PageChange.Interest -> {
                    if (change.isNew) {
                        people.addPageInterest(
                            change.asNew(),
                        )
                    } else {
                        people.savePageInterest(change.id, change.input)
                    }
                }

                is PageChange.NewLink -> {
                    people.addPageLink(change.input)
                }

                is PageChange.Visibility -> {
                    people.setPageVisibility(change.input)
                }

                is PageChange.Order -> {
                    people.orderPageRows(PageOrderInput(change.ids, change.section))
                }

                is PageChange.Remove -> {
                    people.remove(change)
                }

                is PageChange.Publish -> {
                    people.publishOwnPage(change.input)
                }

                PageChange.Unpublish -> {
                    people.unpublishOwnPage()
                }

                is PageChange.Picture -> {
                    people.picture(change.projectId, picture)
                }

                is PageChange.Proof -> {
                    people.provePageRole(change.roleId, change.input)
                }
            }
        }
    }

    override suspend fun share(session: AuthenticatedSession) = perform { people(session).getOwnShare() }

    override suspend fun interestSuggestions(session: AuthenticatedSession) =
        perform { people(session).listInterestSuggestions() }.suggestions

    override suspend fun mission(session: AuthenticatedSession) = perform { people(session).getPageMission() }.pageMission

    override suspend fun skipMission(session: AuthenticatedSession) = perform<Unit> { people(session).skipPageMission() }

    override suspend fun importCv(
        session: AuthenticatedSession,
        file: PickedFile,
    ): String {
        val pathname = upload(session, file)
        return perform { writing(session).importPageCv(PageImportInput(pathname)) }.generationId
    }

    override suspend fun askWorkCode(
        session: AuthenticatedSession,
        roleId: UUID,
        email: String,
    ): UUID = perform { people(session).createWorkEmailCode(roleId, WorkEmailInput(email)) }.id

    override suspend fun askForReview(session: AuthenticatedSession) =
        perform<Unit> { people(session).requestPageReview(PageReviewRequestInput()) }

    /** Upright and small enough to send: the server cuts it to its place. */
    private suspend fun photo(file: PickedFile) = withContext(Dispatchers.IO) { file.shrunkPhoto(kinds = PICTURE_KINDS) }

    private companion object {
        val PICTURE_KINDS = setOf("image/jpeg", "image/png", "image/webp")
    }

    /** It takes none of the uploads their material counts. */
    private suspend fun upload(
        session: AuthenticatedSession,
        file: PickedFile,
    ): String {
        val pathname = file.uploadPathname(session)
        api.uploadPrivateFile(session, pathname, file, purpose = UploadTokenRequestPayload.Purpose.PAGE)
        return pathname
    }
}

private suspend fun PeopleApi.remove(change: PageChange.Remove) =
    when (change.section) {
        PageSection.Interests -> removePageInterest(change.id)
        PageSection.Links -> removePageLink(change.id)
        PageSection.Projects -> removePageProject(change.id)
        PageSection.Roles -> removePageRole(change.id)
        PageSection.Skills -> removePageSkill(change.id)
    }

/** Puts the [uploaded] picture on their photo or on a project; without one it takes what's there off. */
private suspend fun PeopleApi.picture(
    projectId: UUID?,
    uploaded: PagePictureInput?,
) = when {
    projectId == null -> if (uploaded == null) removePagePhoto() else savePagePhoto(uploaded)
    uploaded == null -> removePageProjectPicture(projectId)
    else -> savePageProjectPicture(projectId, uploaded)
}

private fun PageChange.Role.asNew() =
    NewPageRole(
        isCurrent = input.isCurrent,
        kind = NewPageRole.Kind.entries.first { it.value == input.kind.value },
        placeName = input.placeName,
        title = input.title,
        id = id,
        ended = input.ended,
        line = input.line,
        organizationId = input.organizationId,
        started = input.started,
    )

private fun PageChange.Project.asNew() =
    NewPageProject(
        title = input.title,
        id = id,
        about = input.about,
        line = input.line,
        roleId = input.roleId,
        skillIds = input.skillIds,
        url = input.url,
    )

private fun PageChange.Skill.asNew() = NewPageSkill(id = id, name = name.orEmpty(), projectIds = projectIds, roleIds = roleIds)

private fun PageChange.Skill.input() = PageSkillInput(projectIds = projectIds, roleIds = roleIds, name = name)

private fun PageChange.Interest.asNew() =
    NewPageInterest(
        title = input.title,
        verb = NewPageInterest.Verb.entries.first { it.value == input.verb.value },
        id = id,
        line = input.line,
        productId = input.productId,
    )
