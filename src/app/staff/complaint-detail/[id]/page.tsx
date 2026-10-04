import { redirect } from "next/navigation";

export default function ComplaintDetailRedirect({ params }: { params: { id: string } }) {
  redirect(`/staff/complaints/${params.id}`);
}
