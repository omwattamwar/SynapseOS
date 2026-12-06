import { PageHeader } from "@/components/layout/PageHeader";
import CampusMapClient from "./CampusMapClient";
import { getServerActor } from "@/lib/server-auth";

export const metadata = {
  title: "Campus Map - SynapseOS",
};

export default async function CampusMapPage() {
  const actor = await getServerActor();

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-12">
      <PageHeader
        title="Interactive Campus Map"
        subtitle="Live 2D view of infrastructure health across VIT Pune."
      />
      <CampusMapClient uid={actor?.uid || ""} />
    </div>
  );
}
