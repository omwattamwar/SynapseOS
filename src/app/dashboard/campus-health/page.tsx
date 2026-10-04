import { cookies } from "next/headers"
import { PageHeader } from "@/components/layout/PageHeader"
import CampusOverviewClient from "./CampusOverviewClient"

export const metadata = {
  title: 'Campus Health - SynapseOS',
};

export default function CampusMapPage() {
  const sessionCookie = cookies().get("synapseos-session")?.value;
  let uid = "";
  if (sessionCookie) {
    try {
      const session = JSON.parse(sessionCookie);
      uid = session.uid || "";
    } catch(e) {}
  }

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-12">
      <PageHeader 
        title="Campus Health Overview" 
        subtitle="Live view of infrastructure health across all buildings." 
      />
      <CampusOverviewClient uid={uid} />
    </div>
  )
}
