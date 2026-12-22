import { ClientMessagesProvider } from "@/i18n/client-messages-provider";
import { LearnerClock } from "@zoonk/learner-web/components/learner/learner-clock";
import "@/app/utilities.css";

export default function Layout({ children }: LayoutProps<"/[lang]/mistakes/practice">) {
  return (
    <ClientMessagesProvider scope="learn">
      <LearnerClock>{children}</LearnerClock>
    </ClientMessagesProvider>
  );
}
