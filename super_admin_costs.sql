-- Phase 12: Super Admin Cost Tracking
-- Run this in your Supabase SQL Editor

ALTER TABLE public.complaints 
ADD COLUMN IF NOT EXISTS estimated_cost NUMERIC DEFAULT 0,
ADD COLUMN IF NOT EXISTS actual_cost NUMERIC DEFAULT 0;

-- Optional: Populate some existing records with random data to make the charts immediately visible
-- UPDATE public.complaints SET estimated_cost = (random() * 500 + 50) WHERE status IN ('OPEN', 'IN_PROGRESS', 'ASSIGNED');
-- UPDATE public.complaints SET estimated_cost = (random() * 500 + 50), actual_cost = (random() * 500 + 50) WHERE status IN ('RESOLVED', 'VERIFIED');
