import JobsClient from "./JobsClient";
import { getServerActor } from "@/lib/server-auth";

export default async function JobsPage() {
  const actor = await getServerActor();
  return <JobsClient uid={actor?.uid || ""} />;
}
