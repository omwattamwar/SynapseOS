import HistoryClient from "./HistoryClient";
import { getServerActor } from "@/lib/server-auth";

export default async function HistoryPage() {
  const actor = await getServerActor();
  return <HistoryClient uid={actor?.uid || ""} />;
}
