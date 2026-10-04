import StaffProfileClient from "./StaffProfileClient"
import { cookies } from "next/headers"

export default function StaffProfilePage() {
  const session = cookies().get("synapseos-session")?.value
  let uid = ""
  if (session) {
    try {
      uid = JSON.parse(session).uid
    } catch(e) {}
  }

  return <StaffProfileClient uid={uid} />
}

