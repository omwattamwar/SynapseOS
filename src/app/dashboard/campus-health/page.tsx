import { PageHeader } from "@/components/layout/PageHeader";
import CampusOverviewClient from "./CampusOverviewClient";
import { getServerActor } from "@/lib/server-auth";

export const metadata = {
  title: "Campus Health - SynapseOS",
};

export default async function CampusHealthPage() {
  const actor = await getServerActor();

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-12">
      <PageHeader
        title="Campus Health Overview"
        subtitle="Live view of infrastructure health across all buildings."
      />
      <CampusOverviewClient uid={actor?.uid || ""} />
    </div>
  );
}
