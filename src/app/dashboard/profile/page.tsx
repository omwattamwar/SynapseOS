import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import ProfileClient from "./ProfileClient"
import { PageHeader } from "@/components/layout/PageHeader"

export default function StudentProfilePage() {
  const sessionStr = cookies().get("synapseos-session")?.value;
  
  if (!sessionStr) {
    redirect("/login")
  }
  
  const session = JSON.parse(sessionStr);
  const uid = session?.uid;

  if (!uid) {
    redirect("/login")
  }

  return (
    <div className="max-w-6xl mx-auto pb-12">
      <PageHeader 
        title="Student Profile" 
        subtitle="Manage your personal information, academic details, and notification preferences." 
      />
      <ProfileClient uid={uid} />
    </div>
  )
}

