import { redirect } from "next/navigation";
import ProfileClient from "./ProfileClient";
import { PageHeader } from "@/components/layout/PageHeader";
import { getServerActor } from "@/lib/server-auth";

export default async function StudentProfilePage() {
  const actor = await getServerActor();
  if (!actor?.uid) {
    redirect("/login");
  }

  return (
    <div className="max-w-6xl mx-auto pb-12">
      <PageHeader
        title="Student Profile"
        subtitle="Manage your personal information, academic details, and notification preferences."
      />
      <ProfileClient uid={actor.uid} />
    </div>
  );
}
