import { PersonMissing } from "@/components/people/person-not-found";
import { readProfile } from "@/lib/people/read-profile";
import { getPublicProject } from "@zoonk/core/people/public/get-public-person";
import { Page } from "@zoonk/learn/_components/page";
import { LearnPageBar } from "@zoonk/learn/shell/learn-bar";
import { OwnProject } from "@zoonk/learner-web/people/own/own-project";
import { PersonBlocked } from "@zoonk/learner-web/people/person-blocked";
import { PersonMenu } from "@zoonk/learner-web/people/person-menu";
import { PersonProjectPage } from "@zoonk/learner-web/people/project-page";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { readSocialLink } from "@zoonk/utils/social-links";
import { Suspense } from "react";

export { getReaderMetadata as generateMetadata } from "@/lib/people/reader-metadata";

type Props = PageProps<"/[lang]/readers/[username]/projects/[projectId]">;

async function ReaderProject({ params }: Pick<Props, "params">) {
  const { projectId, username } = await params;
  const profile = await readProfile(username);

  if (profile.kind === "own") {
    const project = profile.page.projects.find(({ id }) => id === projectId);

    return project ? (
      <OwnProject
        home={profile.home}
        link={
          project.url
            ? { network: readSocialLink(project.url)?.network ?? null, url: project.url }
            : null
        }
        page={profile.page}
        projectId={projectId}
      />
    ) : (
      <PersonMissing />
    );
  }

  if (profile.kind === "blocked") {
    return <PersonBlocked name={profile.name} username={username} />;
  }

  const project =
    profile.kind === "person" ? await getPublicProject({ projectId, username }) : null;

  if (!project || profile.kind !== "person") {
    return <PersonMissing />;
  }

  return (
    <PersonProjectPage
      menu={
        <PersonMenu
          isVisitor={profile.isFollowing === null}
          name={project.person.name}
          project={{ id: project.id, title: project.title }}
          username={username}
        />
      }
      project={project}
    />
  );
}

function ProjectSkeleton() {
  return (
    <div aria-busy="true" className="contents">
      <LearnPageBar back={{ href: "/today" }} />
      <Page>
        <Skeleton className="aspect-3/2 w-full max-w-3xl rounded-xl" />
        <Skeleton className="h-8 w-60 rounded-md" />
      </Page>
    </div>
  );
}

export default function ReaderProjectPage({ params }: Props) {
  return (
    <Suspense fallback={<ProjectSkeleton />}>
      <ReaderProject params={params} />
    </Suspense>
  );
}
