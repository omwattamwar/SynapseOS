import { cookies } from "next/headers"
import { StudentSidebar } from "@/components/layout/StudentSidebar"
import { StudentTopBar } from "@/components/layout/StudentTopBar"

export default function StudentLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const sessionCookie = cookies().get("synapseos-session")?.value;
  let uid = "";
  if (sessionCookie) {
    try {
      uid = JSON.parse(sessionCookie).uid;
    } catch(e) {}
  }

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50 dark:bg-slate-950">
      <StudentSidebar uid={uid} />
      <div className="flex flex-1 flex-col overflow-hidden">
        <StudentTopBar uid={uid} />
        <main className="flex-1 overflow-y-auto p-6 md:p-8">
          {children}
        </main>
      </div>
    </div>
  )
}

