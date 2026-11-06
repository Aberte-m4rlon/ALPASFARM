BEGIN;

-- Keep the camera's permanent hardware identity and its temporary DHCP lease
-- in the private, service-role-only gateway status row.
ALTER TABLE public.camera_gateway_runtime_status
  ADD COLUMN IF NOT EXISTS camera_discovery_state text NOT NULL DEFAULT 'unknown',
  ADD COLUMN IF NOT EXISTS camera_mac text,
  ADD COLUMN IF NOT EXISTS current_camera_ip inet,
  ADD COLUMN IF NOT EXISTS camera_last_discovered_at timestamptz;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.camera_gateway_runtime_status'::regclass
      AND conname = 'camera_gateway_runtime_status_discovery_state_check'
  ) THEN
    ALTER TABLE public.camera_gateway_runtime_status
      ADD CONSTRAINT camera_gateway_runtime_status_discovery_state_check
      CHECK (camera_discovery_state IN ('discovering', 'found', 'not_found', 'unknown')) NOT VALID;
  END IF;
END;
$$;
ALTER TABLE public.camera_gateway_runtime_status
  VALIDATE CONSTRAINT camera_gateway_runtime_status_discovery_state_check;

CREATE OR REPLACE FUNCTION public.record_camera_gateway_discovery_status(
  p_user_id uuid,
  p_discovery_state text,
  p_camera_mac text,
  p_current_camera_ip inet,
  p_last_discovered_at timestamptz
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public
AS $$
DECLARE
  v_mac text;
BEGIN
  v_mac := regexp_replace(upper(coalesce(p_camera_mac, '')), '[:-]', '', 'g');
  IF p_user_id IS NULL
     OR p_discovery_state IS NULL
     OR p_discovery_state NOT IN ('discovering', 'found', 'not_found', 'unknown')
     OR p_camera_mac IS NULL
     OR v_mac !~ '^[0-9A-F]{12}$'
     OR p_last_discovered_at > clock_timestamp() + interval '60 seconds'
     OR (p_current_camera_ip IS NOT NULL AND (
       family(p_current_camera_ip) <> 4
       OR NOT (
         p_current_camera_ip << inet '10.0.0.0/8'
         OR p_current_camera_ip << inet '172.16.0.0/12'
         OR p_current_camera_ip << inet '192.168.0.0/16'
       )
     ))
     OR (p_discovery_state = 'found' AND (p_current_camera_ip IS NULL OR p_last_discovered_at IS NULL))
     OR (p_discovery_state <> 'found' AND p_current_camera_ip IS NOT NULL) THEN
    RAISE EXCEPTION 'Invalid camera discovery status.' USING errcode = '22023';
  END IF;

  INSERT INTO public.camera_gateway_runtime_status(
    user_id, camera_discovery_state, camera_mac, current_camera_ip,
    camera_last_discovered_at, updated_at
  ) VALUES (
    p_user_id, p_discovery_state, v_mac, p_current_camera_ip,
    p_last_discovered_at, clock_timestamp()
  ) ON CONFLICT (user_id) DO UPDATE SET
    camera_discovery_state = EXCLUDED.camera_discovery_state,
    camera_mac = EXCLUDED.camera_mac,
    current_camera_ip = EXCLUDED.current_camera_ip,
    camera_last_discovered_at = coalesce(EXCLUDED.camera_last_discovered_at,
      public.camera_gateway_runtime_status.camera_last_discovered_at),
    updated_at = clock_timestamp();

  RETURN jsonb_build_object('accepted', true, 'discovery_state', p_discovery_state);
END;
$$;

REVOKE ALL ON FUNCTION public.record_camera_gateway_discovery_status(uuid, text, text, inet, timestamptz)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_camera_gateway_discovery_status(uuid, text, text, inet, timestamptz)
  TO service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;
