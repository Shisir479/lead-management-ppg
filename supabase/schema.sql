-- ============================================================================
-- Lead Management CRM - Supabase PostgreSQL Schema & RLS Policies
-- ============================================================================

-- 1. Custom Enum Types
DO $$ BEGIN
  CREATE TYPE public.user_role AS ENUM ('admin', 'manager', 'agent');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.business_category AS ENUM ('real_estate', 'ecommerce');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.lead_status AS ENUM ('new', 'contacted', 'interested', 'converted', 'lost');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.lead_source AS ENUM (
    'facebook_lead_ads',
    'facebook_messenger',
    'instagram_dm',
    'whatsapp',
    'tiktok_lead_gen',
    'website_form',
    'phone_call',
    'manual'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 2. Tables
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  role public.user_role NOT NULL DEFAULT 'agent',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  phone TEXT,
  normalized_phone TEXT,
  email TEXT,
  normalized_email TEXT,
  source public.lead_source NOT NULL,
  external_id TEXT,
  additional_sources JSONB NOT NULL DEFAULT '[]'::jsonb,
  business_category public.business_category NOT NULL DEFAULT 'real_estate',
  status public.lead_status NOT NULL DEFAULT 'new',
  interested_product_or_project TEXT,
  budget TEXT,
  location TEXT,
  raw_message TEXT,
  assigned_agent_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.lead_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id UUID NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  source public.lead_source NOT NULL,
  direction TEXT NOT NULL DEFAULT 'inbound' CHECK (direction IN ('inbound', 'outbound')),
  sender_external_id TEXT,
  message_text TEXT NOT NULL,
  extracted_phone TEXT,
  extracted_email TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.lead_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id UUID NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  author_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  note TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.follow_ups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id UUID NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  assigned_agent_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  due_at TIMESTAMPTZ NOT NULL,
  is_completed BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Indexes for Performance & Duplicate Detection
CREATE INDEX IF NOT EXISTS idx_leads_normalized_phone
  ON public.leads (normalized_phone) WHERE normalized_phone IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_leads_normalized_email
  ON public.leads (normalized_email) WHERE normalized_email IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_leads_external_id
  ON public.leads (external_id) WHERE external_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_leads_assigned_agent
  ON public.leads (assigned_agent_id);

CREATE INDEX IF NOT EXISTS idx_leads_status
  ON public.leads (status);

CREATE INDEX IF NOT EXISTS idx_leads_source
  ON public.leads (source);

CREATE INDEX IF NOT EXISTS idx_leads_category
  ON public.leads (business_category);

-- 4. Triggers (updated_at & auto-profile creation)
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_leads_updated_at ON public.leads;
CREATE TRIGGER trg_leads_updated_at
  BEFORE UPDATE ON public.leads
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    COALESCE(NEW.email, ''),
    COALESCE((NEW.raw_user_meta_data->>'role')::public.user_role, 'agent')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 5. Row Level Security (RLS)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.follow_ups ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS public.user_role AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid();
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

-- Profiles Policies
DROP POLICY IF EXISTS "Profiles: self or admin/manager select" ON public.profiles;
CREATE POLICY "Profiles: self or admin/manager select" ON public.profiles
  FOR SELECT USING (
    id = auth.uid() OR public.get_my_role() IN ('admin', 'manager')
  );

DROP POLICY IF EXISTS "Profiles: admin update any or self update name" ON public.profiles;
CREATE POLICY "Profiles: admin update any or self update name" ON public.profiles
  FOR UPDATE USING (
    id = auth.uid() OR public.get_my_role() = 'admin'
  );

-- Leads Policies
DROP POLICY IF EXISTS "Leads: role-based select" ON public.leads;
CREATE POLICY "Leads: role-based select" ON public.leads
  FOR SELECT USING (
    public.get_my_role() IN ('admin', 'manager')
    OR assigned_agent_id = auth.uid()
  );

DROP POLICY IF EXISTS "Leads: role-based insert" ON public.leads;
CREATE POLICY "Leads: role-based insert" ON public.leads
  FOR INSERT WITH CHECK (
    public.get_my_role() IN ('admin', 'manager')
    OR assigned_agent_id = auth.uid()
  );

DROP POLICY IF EXISTS "Leads: role-based update" ON public.leads;
CREATE POLICY "Leads: role-based update" ON public.leads
  FOR UPDATE USING (
    public.get_my_role() IN ('admin', 'manager')
    OR assigned_agent_id = auth.uid()
  );

DROP POLICY IF EXISTS "Leads: admin delete" ON public.leads;
CREATE POLICY "Leads: admin delete" ON public.leads
  FOR DELETE USING (
    public.get_my_role() = 'admin'
  );

-- Lead Messages Policies
DROP POLICY IF EXISTS "Lead messages: role-based access" ON public.lead_messages;
CREATE POLICY "Lead messages: role-based access" ON public.lead_messages
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.leads l
      WHERE l.id = lead_messages.lead_id
        AND (public.get_my_role() IN ('admin', 'manager') OR l.assigned_agent_id = auth.uid())
    )
  );

-- Lead Notes Policies
DROP POLICY IF EXISTS "Lead notes: role-based access" ON public.lead_notes;
CREATE POLICY "Lead notes: role-based access" ON public.lead_notes
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.leads l
      WHERE l.id = lead_notes.lead_id
        AND (public.get_my_role() IN ('admin', 'manager') OR l.assigned_agent_id = auth.uid())
    )
  );

-- Follow-ups Policies
DROP POLICY IF EXISTS "Follow-ups: role-based access" ON public.follow_ups;
CREATE POLICY "Follow-ups: role-based access" ON public.follow_ups
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.leads l
      WHERE l.id = follow_ups.lead_id
        AND (public.get_my_role() IN ('admin', 'manager') OR l.assigned_agent_id = auth.uid())
    )
  );
