import ComplaintsClient from "./ComplaintsClient";
import { getServerActor } from "@/lib/server-auth";

export default async function ComplaintsPage() {
  const actor = await getServerActor();
  return <ComplaintsClient uid={actor?.uid || ""} />;
}
