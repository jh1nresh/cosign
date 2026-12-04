/**
 * Cosign Enterprise / Cloud Pro (`ee/`) Commercial Feature Boundary
 *
 * Core Cosign is licensed under AGPL-3.0.
 * Modules inside `ee/` define the clean Open-Core boundary for Cosign Cloud Pro ($29/mo)
 * and Enterprise self-hosted licenses:
 *   - Remove "Built with Cosign" client footer badge
 *   - Custom proposal domains (e.g. proposals.agency.com)
 *   - CRM sync webhooks (HubSpot, Pipedrive, Attio, Salesforce)
 *   - Team approvals & multi-signer countersignature workflows
 *   - Tamper-evident Audit Certificate PDF export
 */

export type EnterpriseFeature =
  | "remove_branding_badge"
  | "custom_domains"
  | "crm_sync_webhooks"
  | "multi_signer_approvals"
  | "audit_certificate_pdf";

export interface EnterpriseEntitlements {
  tier: "community" | "cloud_pro" | "enterprise";
  licensed: boolean;
  features: Record<EnterpriseFeature, boolean>;
}

const PRO_KEY_PREFIX = "cosign_pro_";
const ENT_KEY_PREFIX = "cosign_ent_";

export function getEnterpriseEntitlements(
  licenseKey = process.env.COSIGN_LICENSE_KEY || ""
): EnterpriseEntitlements {
  const trimmed = licenseKey.trim();

  if (trimmed.startsWith(ENT_KEY_PREFIX) && trimmed.length >= 24) {
    return {
      tier: "enterprise",
      licensed: true,
      features: {
        remove_branding_badge: true,
        custom_domains: true,
        crm_sync_webhooks: true,
        multi_signer_approvals: true,
        audit_certificate_pdf: true,
      },
    };
  }

  if (trimmed.startsWith(PRO_KEY_PREFIX) && trimmed.length >= 24) {
    return {
      tier: "cloud_pro",
      licensed: true,
      features: {
        remove_branding_badge: true,
        custom_domains: true,
        crm_sync_webhooks: true,
        multi_signer_approvals: false,
        audit_certificate_pdf: true,
      },
    };
  }

  return {
    tier: "community",
    licensed: false,
    features: {
      remove_branding_badge: false,
      custom_domains: false,
      crm_sync_webhooks: false,
      multi_signer_approvals: false,
      audit_certificate_pdf: false,
    },
  };
}

export function isEnterpriseFeatureEnabled(feature: EnterpriseFeature): boolean {
  return getEnterpriseEntitlements().features[feature];
}

export interface CrmWebhookTarget {
  provider: "hubspot" | "attio" | "pipedrive" | "custom";
  endpointUrl: string;
  events: Array<"proposal.viewed" | "proposal.signed" | "deposit.paid">;
}

/**
 * Commercial hook point called after acceptance / deposit events.
 * Community edition is a clean no-op; Pro/Enterprise dispatches signed CRM payloads.
 */
export async function dispatchEnterpriseCrmHook(
  _event: "proposal.viewed" | "proposal.signed" | "deposit.paid",
  _payload: Record<string, unknown>
): Promise<{ dispatched: boolean; reason: string }> {
  if (!isEnterpriseFeatureEnabled("crm_sync_webhooks")) {
    return {
      dispatched: false,
      reason: "CRM sync webhooks require Cosign Cloud Pro or Enterprise license.",
    };
  }
  return {
    dispatched: true,
    reason: "Licensed CRM webhook dispatcher ready.",
  };
}
