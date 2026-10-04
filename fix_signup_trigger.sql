-- 1. THE ULTIMATE PURGE: Find and drop ALL custom triggers on auth.users
DO 
DECLARE
    t_name text;
BEGIN
    FOR t_name IN
        SELECT t.tgname
        FROM pg_trigger t
        JOIN pg_class c ON t.tgrelid = c.oid
        JOIN pg_namespace n ON c.relnamespace = n.oid
        JOIN pg_proc p ON t.tgfoid = p.oid
        JOIN pg_namespace pn ON p.pronamespace = pn.oid
        WHERE n.nspname = 'auth' 
          AND c.relname = 'users'
          AND pn.nspname = 'public'
    LOOP
        EXECUTE 'DROP TRIGGER IF EXISTS "' || t_name || '" ON auth.users CASCADE';
    END LOOP;
END ;

-- 2. Drop any lingering old functions
DROP FUNCTION IF EXISTS public.handle_new_user() CASCADE;
DROP FUNCTION IF EXISTS public.create_profile_for_user() CASCADE;

-- 3. Create the bulletproof function
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS 
BEGIN
  INSERT INTO public.profiles (id, full_name, role)
  VALUES (
    new.id,
    COALESCE(new.raw_user_meta_data->>'full_name', 'Unknown User'),
    COALESCE(new.raw_user_meta_data->>'role', 'STUDENT')
  )
  ON CONFLICT (id) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    role = EXCLUDED.role;
  
  RETURN new;
END;
;

-- 4. Attach exclusively
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();
