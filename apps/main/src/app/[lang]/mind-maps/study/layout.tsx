import { LearnerClock } from "@/components/learner/learner-clock";
import { ClientMessagesProvider } from "@/i18n/client-messages-provider";

export default function Layout({ children }: LayoutProps<"/[lang]/mind-maps/study">) {
  return (
    <ClientMessagesProvider scope="learn">
      <LearnerClock>{children}</LearnerClock>
    </ClientMessagesProvider>
  );
}
