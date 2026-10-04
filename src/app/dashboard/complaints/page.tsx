import ComplaintsClient from "./ComplaintsClient"
import { cookies } from "next/headers"

export default function ComplaintsPage() {
  const session = cookies().get("synapseos-session")?.value
  let uid = ""
  if (session) {
    try {
      uid = JSON.parse(session).uid
    } catch(e) {}
  }

  return <ComplaintsClient uid={uid} />
}

