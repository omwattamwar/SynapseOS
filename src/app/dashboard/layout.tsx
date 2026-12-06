import { redirect } from "next/navigation";
import { StudentSidebar } from "@/components/layout/StudentSidebar";
import { StudentTopBar } from "@/components/layout/StudentTopBar";
import { AuthSyncProvider } from "@/components/AuthSyncProvider";
import { getServerActor } from "@/lib/server-auth";

export default async function StudentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const actor = await getServerActor();
  if (!actor) {
    redirect("/login");
  }
  if (actor.accountType !== "user") {
    redirect("/staff/dashboard");
  }

  return (
    <AuthSyncProvider expectedUid={actor.uid}>
      <div className="flex h-screen overflow-hidden bg-slate-50 dark:bg-slate-950">
        <StudentSidebar uid={actor.uid} />
        <div className="flex flex-1 flex-col overflow-hidden">
          <StudentTopBar uid={actor.uid} />
          <main className="flex-1 overflow-y-auto p-6 md:p-8">{children}</main>
        </div>
      </div>
    </AuthSyncProvider>
  );
}
