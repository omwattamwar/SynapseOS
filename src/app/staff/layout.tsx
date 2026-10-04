import { cookies } from "next/headers"
import { StaffSidebar } from "@/components/layout/StaffSidebar"
import { StaffTopBar } from "@/components/layout/StaffTopBar"

export default function StaffLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const sessionCookie = cookies().get("synapseos-session")?.value;
  let uid = "";
  let staffRole = "";
  if (sessionCookie) {
    try {
      const session = JSON.parse(sessionCookie);
      uid = session.uid;
      staffRole = session.staffRole || session.role;
    } catch(e) {}
  }

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50 dark:bg-slate-900">
      <StaffSidebar role={staffRole} />
      <div className="flex flex-1 flex-col overflow-hidden">
        <StaffTopBar uid={uid} staffRole={staffRole} />
        <main className="flex-1 overflow-y-auto p-8">
          {children}
        </main>
      </div>
    </div>
  )
}

