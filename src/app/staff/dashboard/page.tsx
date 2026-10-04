import { cookies } from "next/headers"
import AdminDashboard from "@/components/dashboards/AdminDashboard"
import MaintenanceDashboard from "@/components/dashboards/MaintenanceDashboard"
import SuperAdminDashboard from "@/components/dashboards/SuperAdminDashboard"

export default async function StaffDashboard() {
  const sessionCookie = cookies().get("synapseos-session")?.value;
  let role = "";
  let uid = "";
  let fullName = "Technician";
  if (sessionCookie) {
    try {
      const session = JSON.parse(sessionCookie);
      role = session.staffRole || session.role || "";
      uid = session.uid || "";
      fullName = session.full_name || "Technician";
    } catch(e) {}
  }

  if (role === "maintenance") {
    return <MaintenanceDashboard uid={uid} initialName={fullName} />;
  } else if (role === "super_admin") {
    return <SuperAdminDashboard />;
  } else {
    // Default to admin for safety, though middleware protects
    return <AdminDashboard />;
  }
}
