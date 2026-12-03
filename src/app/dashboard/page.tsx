import { isStripeConfigured } from "@/lib/stripe";
import { isAdminAuthRequired } from "@/lib/auth";
import { DashboardClient } from "@/components/DashboardClient";

export const dynamic = "force-dynamic";

export default function DashboardPage() {
  return (
    <DashboardClient
      stripeMode={isStripeConfigured() ? "live" : "simulator"}
      adminAuthProtected={isAdminAuthRequired()}
    />
  );
}
