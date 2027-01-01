import { FaceWall, FaceWallPerson } from "@zoonk/learn/_components/face-wall";

type Student = {
  name: { full: string; short: string };
  personId: string;
  href: string;
  detail: React.ReactNode;
  share?: number;
};

export function StudentWall({ students }: { students: readonly Student[] }) {
  return (
    <FaceWall className="max-lg:justify-between">
      {students.map(({ href, name, personId, share, detail }) => (
        <FaceWallPerson
          detail={detail}
          key={personId}
          label={name.short}
          open={{ href }}
          person={{ id: personId, name: name.full }}
          share={share}
        />
      ))}
    </FaceWall>
  );
}
