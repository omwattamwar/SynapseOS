import StaffProfileClient from "./StaffProfileClient";
import { getServerActor } from "@/lib/server-auth";

export default async function StaffProfilePage() {
  const actor = await getServerActor();
  return <StaffProfileClient uid={actor?.uid || ""} />;
}
