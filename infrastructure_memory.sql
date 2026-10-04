-- Phase 10: Infrastructure Memory & Maintenance Overhaul Migrations
-- Run this in your Supabase SQL Editor

-- 1. Create asset_history table for the Infrastructure Memory feature
--    References rooms(id) — NOT locations (which does not exist in this schema)
CREATE TABLE IF NOT EXISTS public.asset_history (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  room_id UUID REFERENCES rooms(id) ON DELETE CASCADE,
  complaint_id UUID REFERENCES complaints(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  incident_date TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  repair_date TIMESTAMP WITH TIME ZONE,
  resolution_status TEXT
);

-- 2. Add necessary columns to profiles for maintenance workflows
ALTER TABLE public.profiles 
ADD COLUMN IF NOT EXISTS availability_status BOOLEAN DEFAULT true;

-- 3. Add necessary columns to complaints for AI verification pipeline
ALTER TABLE public.complaints
ADD COLUMN IF NOT EXISTS after_image_url TEXT,
ADD COLUMN IF NOT EXISTS resolution_notes TEXT,
ADD COLUMN IF NOT EXISTS resolution_confidence INTEGER,
ADD COLUMN IF NOT EXISTS verification_status TEXT,
ADD COLUMN IF NOT EXISTS assigned_to UUID REFERENCES profiles(id) ON DELETE SET NULL,
ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMP WITH TIME ZONE;

-- 4. Enable RLS for asset_history
ALTER TABLE public.asset_history ENABLE ROW LEVEL SECURITY;

-- Allow all authenticated users to insert into asset_history (technicians)
CREATE POLICY "Allow authenticated users to insert asset_history"
  ON public.asset_history FOR INSERT TO authenticated WITH CHECK (true);

-- Allow all authenticated users to read asset_history
CREATE POLICY "Allow authenticated users to read asset_history"
  ON public.asset_history FOR SELECT TO authenticated USING (true);
