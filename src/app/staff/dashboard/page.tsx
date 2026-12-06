import AdminDashboard from "@/components/dashboards/AdminDashboard";
import MaintenanceDashboard from "@/components/dashboards/MaintenanceDashboard";
import SuperAdminDashboard from "@/components/dashboards/SuperAdminDashboard";
import { getServerActor } from "@/lib/server-auth";

export default async function StaffDashboard() {
  const actor = await getServerActor();
  const role = actor?.staffRole || actor?.role || "";
  const uid = actor?.uid || "";
  const fullName = actor?.full_name || "Technician";

  if (role === "maintenance") {
    return <MaintenanceDashboard uid={uid} initialName={fullName} />;
  } else if (role === "super_admin") {
    return <SuperAdminDashboard />;
  } else {
    return <AdminDashboard />;
  }
}
