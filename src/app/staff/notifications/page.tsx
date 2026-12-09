import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/roles";

export const dynamic = "force-dynamic";

export default async function StaffNotificationsPage() {
  const auth = await requireRole(["rider","admin"]);
  redirect(auth.role === "admin" ? "/admin/notifications" : "/rider/notifications");
}

