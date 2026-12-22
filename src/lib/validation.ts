import type { BusinessCategory, LeadSource, LeadStatus } from '@/types/crm';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value);
}

export const VALID_STATUSES: readonly LeadStatus[] = [
  'new',
  'contacted',
  'interested',
  'converted',
  'lost',
];

export const VALID_CATEGORIES: readonly BusinessCategory[] = [
  'real_estate',
  'ecommerce',
];

export const VALID_SOURCES: readonly LeadSource[] = [
  'facebook_lead_ads',
  'facebook_messenger',
  'instagram_dm',
  'whatsapp',
  'tiktok_lead_gen',
  'website_form',
  'phone_call',
  'manual',
];

export function isValidStatus(value: unknown): value is LeadStatus {
  return typeof value === 'string' && (VALID_STATUSES as readonly string[]).includes(value);
}

export function isValidCategory(value: unknown): value is BusinessCategory {
  return typeof value === 'string' && (VALID_CATEGORIES as readonly string[]).includes(value);
}

export function isValidSource(value: unknown): value is LeadSource {
  return typeof value === 'string' && (VALID_SOURCES as readonly string[]).includes(value);
}

export function validatePasswordStrength(password: string): string | null {
  if (password.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  if (!/[A-Z]/.test(password)) {
    return 'Password must contain at least one uppercase letter.';
  }
  if (!/[a-z]/.test(password)) {
    return 'Password must contain at least one lowercase letter.';
  }
  if (!/[0-9]/.test(password)) {
    return 'Password must contain at least one number.';
  }
  return null;
}
