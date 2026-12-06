import { redirect } from "next/navigation";
import { StaffSidebar } from "@/components/layout/StaffSidebar";
import { StaffTopBar } from "@/components/layout/StaffTopBar";
import { AuthSyncProvider } from "@/components/AuthSyncProvider";
import { getServerActor } from "@/lib/server-auth";

export default async function StaffLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const actor = await getServerActor();
  if (!actor) {
    redirect("/login");
  }
  if (actor.accountType !== "staff") {
    redirect("/dashboard");
  }

  const staffRole = actor.staffRole || actor.role;

  return (
    <AuthSyncProvider expectedUid={actor.uid}>
      <div className="flex h-screen overflow-hidden bg-slate-50 dark:bg-slate-900">
        <StaffSidebar role={staffRole} />
        <div className="flex flex-1 flex-col overflow-hidden">
          <StaffTopBar uid={actor.uid} staffRole={staffRole} />
          <main className="flex-1 overflow-y-auto p-8">{children}</main>
        </div>
      </div>
    </AuthSyncProvider>
  );
}
