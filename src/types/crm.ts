export type UserRole = 'admin' | 'manager' | 'agent';

export type BusinessCategory = 'real_estate' | 'ecommerce';

export type LeadStatus = 'new' | 'contacted' | 'interested' | 'converted' | 'lost';

export type LeadSource =
  | 'facebook_lead_ads'
  | 'facebook_messenger'
  | 'instagram_dm'
  | 'whatsapp'
  | 'tiktok_lead_gen'
  | 'website_form'
  | 'phone_call'
  | 'manual';

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  role: UserRole;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface AdditionalSource {
  source: LeadSource;
  external_id?: string | null;
  merged_at: string;
}

export interface Lead {
  id: string;
  name: string;
  phone: string | null;
  normalized_phone: string | null;
  email: string | null;
  normalized_email: string | null;
  source: LeadSource;
  external_id: string | null;
  additional_sources: AdditionalSource[];
  business_category: BusinessCategory;
  status: LeadStatus;
  interested_product_or_project: string | null;
  budget: string | null;
  location: string | null;
  raw_message: string | null;
  assigned_agent_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface LeadMessage {
  id: string;
  lead_id: string;
  source: LeadSource;
  direction: 'inbound' | 'outbound';
  sender_external_id: string | null;
  message_text: string;
  extracted_phone: string | null;
  extracted_email: string | null;
  created_at: string;
}

export interface LeadNote {
  id: string;
  lead_id: string;
  author_id: string | null;
  note: string;
  created_at: string;
}

export interface FollowUp {
  id: string;
  lead_id: string;
  assigned_agent_id: string | null;
  title: string;
  due_at: string;
  is_completed: boolean;
  created_at: string;
}
