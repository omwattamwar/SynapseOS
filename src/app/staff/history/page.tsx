import HistoryClient from "./HistoryClient"
import { cookies } from "next/headers"

export default function HistoryPage() {
  const session = cookies().get("synapseos-session")?.value
  let uid = ""
  if (session) {
    try {
      uid = JSON.parse(session).uid
    } catch(e) {}
  }

  return <HistoryClient uid={uid} />
}

