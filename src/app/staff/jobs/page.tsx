import JobsClient from "./JobsClient"
import { cookies } from "next/headers"

export default function JobsPage() {
  const session = cookies().get("synapseos-session")?.value
  let uid = ""
  if (session) {
    try {
      uid = JSON.parse(session).uid
    } catch(e) {}
  }

  return <JobsClient uid={uid} />
}

