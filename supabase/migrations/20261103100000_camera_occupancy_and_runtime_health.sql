BEGIN;

-- Current shelter occupancy is separate from cumulative entry events. These
-- additive fields preserve every existing session and event row.
ALTER TABLE public.counting_sessions
  ADD COLUMN IF NOT EXISTS initial_inside_goats integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS initial_inside_sheep integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS initial_inside_total integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS inside_goats integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS inside_sheep integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS inside_total integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS final_inside_total integer,
  ADD COLUMN IF NOT EXISTS initial_occupancy_completed_at timestamptz;

ALTER TABLE public.counting_session_events
  ADD COLUMN IF NOT EXISTS event_source text NOT NULL DEFAULT 'crossing';
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.counting_session_events'::regclass
      AND conname = 'counting_session_events_event_source_check'
  ) THEN
    ALTER TABLE public.counting_session_events
      ADD CONSTRAINT counting_session_events_event_source_check
      CHECK (event_source IN ('crossing', 'initial_occupancy')) NOT VALID;
  END IF;
END;
$$;
ALTER TABLE public.counting_session_events
  VALIDATE CONSTRAINT counting_session_events_event_source_check;

-- Backfill occupancy from actual old entry/exit events. Active sessions stay
-- eligible for one camera census; closed sessions retain a frozen final total.
WITH movement AS (
  SELECT session.id AS session_id,
    count(event.id) FILTER (WHERE event.direction = 'entry' AND event.animal_type = 'goat')::integer AS goat_entries,
    count(event.id) FILTER (WHERE event.direction = 'entry' AND event.animal_type = 'sheep')::integer AS sheep_entries,
    count(event.id) FILTER (WHERE event.direction = 'exit')::integer AS exits,
    count(event.id) FILTER (WHERE event.direction = 'exit' AND event.animal_type = 'goat')::integer AS goat_exits,
    count(event.id) FILTER (WHERE event.direction = 'exit' AND event.animal_type = 'sheep')::integer AS sheep_exits
  FROM public.counting_sessions session
  LEFT JOIN public.counting_session_events event ON event.session_id = session.id
  GROUP BY session.id
)
UPDATE public.counting_sessions session
SET inside_goats = greatest(movement.goat_entries - movement.goat_exits, 0),
    inside_sheep = greatest(movement.sheep_entries - movement.sheep_exits, 0),
    inside_total = greatest(movement.goat_entries + movement.sheep_entries - movement.exits, 0),
    missing_goats = greatest(session.required_goats - greatest(movement.goat_entries - movement.goat_exits, 0), 0),
    missing_sheep = greatest(session.required_sheep - greatest(movement.sheep_entries - movement.sheep_exits, 0), 0),
    missing_total = greatest(session.required_total - greatest(movement.goat_entries + movement.sheep_entries - movement.exits, 0), 0),
    initial_occupancy_completed_at = CASE WHEN session.status = 'ONGOING' THEN NULL ELSE coalesce(session.ended_at, session.updated_at, now()) END,
    final_inside_total = CASE WHEN session.status = 'ONGOING' THEN NULL ELSE greatest(movement.goat_entries + movement.sheep_entries - movement.exits, 0) END
FROM movement
WHERE session.id = movement.session_id;

CREATE TABLE IF NOT EXISTS public.camera_gateway_runtime_status (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  camera_state text NOT NULL DEFAULT 'offline' CHECK (camera_state IN ('connected', 'reconnecting', 'offline', 'unknown')),
  detection_state text NOT NULL DEFAULT 'starting' CHECK (detection_state IN ('running', 'starting', 'error', 'stale', 'offline')),
  counting_state text NOT NULL DEFAULT 'initializing' CHECK (counting_state IN ('monitoring', 'initializing', 'waiting', 'error', 'stale', 'offline')),
  api_sync_state text NOT NULL DEFAULT 'unknown' CHECK (api_sync_state IN ('connected', 'degraded', 'unknown')),
  last_frame_received_at timestamptz,
  detection_last_seen_at timestamptz,
  counting_last_update_at timestamptz,
  detected_animal_count integer CHECK (detected_animal_count IS NULL OR detected_animal_count BETWEEN 0 AND 50),
  inside_track_count integer NOT NULL DEFAULT 0 CHECK (inside_track_count BETWEEN 0 AND 200),
  outside_track_count integer NOT NULL DEFAULT 0 CHECK (outside_track_count BETWEEN 0 AND 200),
  new_entry_count integer NOT NULL DEFAULT 0 CHECK (new_entry_count BETWEEN 0 AND 200),
  initial_occupancy_count integer CHECK (initial_occupancy_count IS NULL OR initial_occupancy_count BETWEEN 0 AND 200),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE public.camera_gateway_runtime_status ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.camera_gateway_runtime_status FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.camera_gateway_runtime_status TO service_role;

CREATE OR REPLACE FUNCTION public.record_camera_gateway_runtime_status(
  p_user_id uuid,
  p_camera_state text,
  p_detection_state text,
  p_counting_state text,
  p_api_sync_state text,
  p_last_frame_received_at timestamptz,
  p_detection_last_seen_at timestamptz,
  p_counting_last_update_at timestamptz,
  p_detected_animal_count integer,
  p_inside_track_count integer,
  p_outside_track_count integer,
  p_new_entry_count integer,
  p_initial_occupancy_count integer
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public
AS $$
BEGIN
  IF p_user_id IS NULL
     OR p_camera_state NOT IN ('connected', 'reconnecting', 'offline', 'unknown')
     OR p_detection_state NOT IN ('running', 'starting', 'error', 'stale', 'offline')
     OR p_counting_state NOT IN ('monitoring', 'initializing', 'waiting', 'error', 'stale', 'offline')
     OR p_api_sync_state NOT IN ('connected', 'degraded', 'unknown')
     OR p_detected_animal_count IS NOT NULL AND p_detected_animal_count NOT BETWEEN 0 AND 50
     OR p_inside_track_count NOT BETWEEN 0 AND 200
     OR p_outside_track_count NOT BETWEEN 0 AND 200
     OR p_new_entry_count NOT BETWEEN 0 AND 200
     OR p_initial_occupancy_count IS NOT NULL AND p_initial_occupancy_count NOT BETWEEN 0 AND 200 THEN
    RAISE EXCEPTION 'Invalid camera runtime status.' USING errcode = '22023';
  END IF;
  INSERT INTO public.camera_gateway_runtime_status(
    user_id, camera_state, detection_state, counting_state, api_sync_state,
    last_frame_received_at, detection_last_seen_at, counting_last_update_at,
    detected_animal_count, inside_track_count, outside_track_count, new_entry_count,
    initial_occupancy_count, updated_at
  ) VALUES (
    p_user_id, p_camera_state, p_detection_state, p_counting_state, p_api_sync_state,
    CASE WHEN p_camera_state = 'connected' THEN clock_timestamp() ELSE p_last_frame_received_at END,
    CASE WHEN p_detection_state = 'running' THEN clock_timestamp() ELSE p_detection_last_seen_at END,
    CASE WHEN p_counting_state IN ('monitoring', 'initializing') THEN clock_timestamp() ELSE p_counting_last_update_at END,
    p_detected_animal_count, p_inside_track_count, p_outside_track_count, p_new_entry_count,
    p_initial_occupancy_count, clock_timestamp()
  ) ON CONFLICT (user_id) DO UPDATE SET
    camera_state = EXCLUDED.camera_state,
    detection_state = EXCLUDED.detection_state,
    counting_state = EXCLUDED.counting_state,
    api_sync_state = EXCLUDED.api_sync_state,
    last_frame_received_at = EXCLUDED.last_frame_received_at,
    detection_last_seen_at = EXCLUDED.detection_last_seen_at,
    counting_last_update_at = EXCLUDED.counting_last_update_at,
    detected_animal_count = EXCLUDED.detected_animal_count,
    inside_track_count = EXCLUDED.inside_track_count,
    outside_track_count = EXCLUDED.outside_track_count,
    new_entry_count = EXCLUDED.new_entry_count,
    initial_occupancy_count = EXCLUDED.initial_occupancy_count,
    updated_at = clock_timestamp();
  RETURN jsonb_build_object('accepted', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.complete_camera_initial_occupancy_scan(
  p_user_id uuid,
  p_session_id uuid,
  p_animals jsonb,
  p_camera_id text DEFAULT 'C320WS-01'
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public
AS $$
DECLARE
  v_session public.counting_sessions%rowtype;
  v_animal jsonb;
  v_goats integer := 0;
  v_sheep integer := 0;
  v_count integer := 0;
  v_inserted integer := 0;
  v_now timestamptz := clock_timestamp();
BEGIN
  IF p_user_id IS NULL OR p_session_id IS NULL OR p_camera_id IS NULL
     OR length(p_camera_id) NOT BETWEEN 1 AND 128 OR p_animals IS NULL
     OR jsonb_typeof(p_animals) <> 'array' OR jsonb_array_length(p_animals) > 200 THEN
    RAISE EXCEPTION 'Invalid initial camera occupancy scan.' USING errcode = '22023';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_animals) value
    WHERE jsonb_typeof(value) <> 'object'
      OR value->>'event_key' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
      OR value->>'tracking_id' !~ '^T-[0-9]{3,12}$'
      OR value->>'animal_type' NOT IN ('goat', 'sheep')
      OR jsonb_typeof(value->'confidence') <> 'number'
      OR (value->>'confidence')::numeric NOT BETWEEN 0 AND 1
      OR jsonb_typeof(value->'config_revision') <> 'number'
      OR (value->>'config_revision')::numeric < 0
      OR trunc((value->>'config_revision')::numeric) <> (value->>'config_revision')::numeric
  ) OR (
    SELECT count(*) <> count(DISTINCT value->>'tracking_id')
    FROM jsonb_array_elements(p_animals) value
  ) THEN
    RAISE EXCEPTION 'Invalid animal in initial camera occupancy scan.' USING errcode = '22023';
  END IF;

  PERFORM public.finalize_overdue_camera_counting_sessions(p_user_id);
  SELECT * INTO v_session FROM public.counting_sessions
  WHERE id = p_session_id AND user_id = p_user_id AND camera_id = p_camera_id
    AND session_type = 'OVERNIGHT_RETURN' AND status = 'ONGOING'
  FOR UPDATE;
  IF NOT FOUND OR v_session.period_ends_at IS NULL OR v_now >= v_session.period_ends_at THEN
    RETURN jsonb_build_object('acknowledged', false, 'reason', 'no_active_session');
  END IF;
  IF v_session.initial_occupancy_completed_at IS NOT NULL THEN
    RETURN jsonb_build_object(
      'acknowledged', true, 'duplicate', true,
      'inside_total', v_session.inside_total,
      'progress', public.get_camera_counting_session_progress(v_session.id)
    );
  END IF;

  SELECT count(*)::integer,
         count(*) FILTER (WHERE value->>'animal_type' = 'goat')::integer,
         count(*) FILTER (WHERE value->>'animal_type' = 'sheep')::integer
    INTO v_count, v_goats, v_sheep
  FROM jsonb_array_elements(p_animals) value;

  FOR v_animal IN SELECT value FROM jsonb_array_elements(p_animals)
  LOOP
    INSERT INTO public.counting_session_events(
      session_id, user_id, event_key, tracking_id, animal_type, direction,
      confidence, config_revision, detected_at, created_at, event_source
    ) VALUES (
      v_session.id, p_user_id, (v_animal->>'event_key')::uuid,
      v_animal->>'tracking_id', v_animal->>'animal_type', 'entry',
      (v_animal->>'confidence')::numeric, (v_animal->>'config_revision')::bigint,
      v_now, v_now, 'initial_occupancy'
    ) ON CONFLICT (user_id, event_key) DO NOTHING;
    IF FOUND THEN v_inserted := v_inserted + 1; END IF;
  END LOOP;
  IF v_inserted <> v_count THEN
    RAISE EXCEPTION 'Initial occupancy event key already exists.' USING errcode = '23505';
  END IF;

  UPDATE public.counting_sessions SET
    initial_inside_goats = v_goats,
    initial_inside_sheep = v_sheep,
    initial_inside_total = v_count,
    inside_goats = v_goats,
    inside_sheep = v_sheep,
    inside_total = v_count,
    missing_goats = greatest(required_goats - v_goats, 0),
    missing_sheep = greatest(required_sheep - v_sheep, 0),
    missing_total = greatest(required_total - v_count, 0),
    initial_occupancy_completed_at = v_now,
    updated_at = v_now
  WHERE id = v_session.id;

  RETURN jsonb_build_object(
    'acknowledged', true, 'duplicate', false, 'inside_total', v_count,
    'progress', public.get_camera_counting_session_progress(v_session.id)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_camera_counting_session_progress(p_session_id uuid)
RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog, public
AS $$
DECLARE v_session public.counting_sessions%rowtype;
BEGIN
  SELECT * INTO v_session FROM public.counting_sessions WHERE id = p_session_id;
  IF NOT FOUND THEN RETURN NULL; END IF;
  RETURN jsonb_build_object(
    'id', v_session.id, 'user_id', v_session.user_id, 'camera_id', v_session.camera_id,
    'session_type', v_session.session_type, 'status', v_session.status,
    'started_at', v_session.started_at, 'period_hours', v_session.period_hours,
    'period_ends_at', v_session.period_ends_at, 'completed_at', v_session.completed_at,
    'ended_at', v_session.ended_at,
    'required_goats', v_session.required_goats, 'required_sheep', v_session.required_sheep,
    'required_total', v_session.required_total,
    'entered_goats', v_session.entered_goats, 'entered_sheep', v_session.entered_sheep,
    'entered_total', v_session.entered_total,
    'initial_inside_goats', v_session.initial_inside_goats,
    'initial_inside_sheep', v_session.initial_inside_sheep,
    'initial_inside_total', v_session.initial_inside_total,
    'inside_goats', v_session.inside_goats, 'inside_sheep', v_session.inside_sheep,
    'inside_total', v_session.inside_total, 'final_inside_total', v_session.final_inside_total,
    'initial_occupancy_completed_at', v_session.initial_occupancy_completed_at,
    'missing_goats', v_session.missing_goats, 'missing_sheep', v_session.missing_sheep,
    'missing_total', v_session.missing_total,
    'entry_event_count', v_session.entered_total, 'exit_event_count', v_session.exit_event_count,
    'camera_incomplete', v_session.camera_incomplete
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.record_camera_counting_event(
  p_user_id uuid,
  p_session_id uuid,
  p_event_key uuid,
  p_tracking_id text,
  p_animal_type text,
  p_direction text,
  p_confidence numeric,
  p_config_revision bigint,
  p_camera_id text DEFAULT 'C320WS-01'
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public
AS $$
DECLARE
  v_session public.counting_sessions%rowtype;
  v_inserted_id uuid;
  v_detected_at timestamptz;
  v_take_goat integer := 0;
  v_take_sheep integer := 0;
BEGIN
  IF p_user_id IS NULL OR p_event_key IS NULL
     OR p_tracking_id IS NULL OR p_tracking_id !~ '^T-[0-9]{3,12}$'
     OR p_animal_type IS NULL OR p_animal_type NOT IN ('goat', 'sheep')
     OR p_direction IS NULL OR p_direction NOT IN ('entry', 'exit')
     OR p_confidence IS NULL OR p_confidence < 0 OR p_confidence > 1
     OR p_config_revision IS NULL OR p_config_revision < 0
     OR p_camera_id IS NULL THEN
    RAISE EXCEPTION 'Invalid camera counting event.' USING errcode = '22023';
  END IF;
  IF p_session_id IS NULL THEN
    RETURN jsonb_build_object('accepted', true, 'reason', 'no_session_config');
  END IF;
  PERFORM public.finalize_overdue_camera_counting_sessions(p_user_id);
  SELECT * INTO v_session FROM public.counting_sessions
  WHERE id = p_session_id AND user_id = p_user_id AND camera_id = p_camera_id
    AND session_type = 'OVERNIGHT_RETURN' AND status = 'ONGOING'
  FOR UPDATE;
  IF NOT FOUND OR v_session.period_ends_at IS NULL THEN
    RETURN jsonb_build_object('accepted', true, 'reason', 'no_active_session');
  END IF;
  v_detected_at := clock_timestamp();
  IF v_detected_at >= v_session.period_ends_at THEN
    RETURN jsonb_build_object('accepted', true, 'reason', 'counting_period_ended');
  END IF;

  INSERT INTO public.counting_session_events(
    session_id, user_id, event_key, tracking_id, animal_type, direction,
    confidence, config_revision, detected_at, created_at, event_source
  ) VALUES (
    v_session.id, p_user_id, p_event_key, p_tracking_id, p_animal_type, p_direction,
    p_confidence, p_config_revision, v_detected_at, v_detected_at, 'crossing'
  ) ON CONFLICT (user_id, event_key) DO NOTHING
  RETURNING id INTO v_inserted_id;

  IF v_inserted_id IS NOT NULL AND p_direction = 'entry' THEN
    UPDATE public.counting_sessions AS session
    SET entered_goats = session.entered_goats + CASE WHEN p_animal_type = 'goat' THEN 1 ELSE 0 END,
        entered_sheep = session.entered_sheep + CASE WHEN p_animal_type = 'sheep' THEN 1 ELSE 0 END,
        entered_total = session.entered_total + 1,
        inside_goats = session.inside_goats + CASE WHEN p_animal_type = 'goat' THEN 1 ELSE 0 END,
        inside_sheep = session.inside_sheep + CASE WHEN p_animal_type = 'sheep' THEN 1 ELSE 0 END,
        inside_total = session.inside_total + 1,
        missing_goats = greatest(session.required_goats - session.inside_goats - CASE WHEN p_animal_type = 'goat' THEN 1 ELSE 0 END, 0),
        missing_sheep = greatest(session.required_sheep - session.inside_sheep - CASE WHEN p_animal_type = 'sheep' THEN 1 ELSE 0 END, 0),
        missing_total = greatest(session.required_total - session.inside_total - 1, 0),
        updated_at = v_detected_at
    WHERE session.id = v_session.id;
  ELSIF v_inserted_id IS NOT NULL AND p_direction = 'exit' THEN
    IF p_animal_type = 'goat' AND v_session.inside_goats > 0 THEN
      v_take_goat := 1;
    ELSIF p_animal_type = 'sheep' AND v_session.inside_sheep > 0 THEN
      v_take_sheep := 1;
    ELSIF v_session.inside_goats > 0 THEN
      v_take_goat := 1;
    ELSIF v_session.inside_sheep > 0 THEN
      v_take_sheep := 1;
    END IF;
    UPDATE public.counting_sessions AS session
    SET exit_event_count = session.exit_event_count + 1,
        inside_goats = greatest(session.inside_goats - v_take_goat, 0),
        inside_sheep = greatest(session.inside_sheep - v_take_sheep, 0),
        inside_total = greatest(session.inside_total - 1, 0),
        missing_goats = greatest(session.required_goats - greatest(session.inside_goats - v_take_goat, 0), 0),
        missing_sheep = greatest(session.required_sheep - greatest(session.inside_sheep - v_take_sheep, 0), 0),
        missing_total = greatest(session.required_total - greatest(session.inside_total - 1, 0), 0),
        updated_at = v_detected_at
    WHERE session.id = v_session.id;
  END IF;
  RETURN jsonb_build_object(
    'accepted', true, 'duplicate', v_inserted_id IS NULL, 'event_id', v_inserted_id,
    'session_id', v_session.id,
    'progress', public.get_camera_counting_session_progress(v_session.id)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.finish_camera_counting_session(
  p_user_id uuid,
  p_session_id uuid,
  p_status text
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public
AS $$
DECLARE
  v_session public.counting_sessions%rowtype;
  v_now timestamptz := clock_timestamp();
BEGIN
  IF p_status <> 'CANCELLED' THEN
    RAISE EXCEPTION 'An overnight count can only be cancelled before its end time.' USING errcode = '22023';
  END IF;
  PERFORM public.finalize_overdue_camera_counting_sessions(p_user_id);
  SELECT * INTO v_session FROM public.counting_sessions
  WHERE id = p_session_id AND user_id = p_user_id AND session_type = 'OVERNIGHT_RETURN'
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Counting session not found.' USING errcode = 'P0002'; END IF;
  IF v_session.status = 'ONGOING' THEN
    UPDATE public.counting_session_camera_outages
      SET ended_at = v_now WHERE session_id = p_session_id AND ended_at IS NULL;
    UPDATE public.counting_sessions
    SET status = 'CANCELLED', ended_at = v_now, completed_at = NULL,
        final_inside_total = CASE WHEN initial_occupancy_completed_at IS NOT NULL THEN inside_total ELSE NULL END,
        updated_at = v_now
    WHERE id = p_session_id AND status = 'ONGOING';
  END IF;
  RETURN public.get_camera_counting_session_progress(p_session_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.finalize_overdue_camera_counting_sessions(p_user_id uuid DEFAULT NULL)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public
AS $$
DECLARE
  v_session public.counting_sessions%rowtype;
  v_status text;
  v_count integer := 0;
  v_has_outage boolean;
BEGIN
  FOR v_session IN
    SELECT * FROM public.counting_sessions
    WHERE session_type = 'OVERNIGHT_RETURN' AND status = 'ONGOING'
      AND period_ends_at IS NOT NULL AND period_ends_at <= clock_timestamp()
      AND (p_user_id IS NULL OR user_id = p_user_id)
    ORDER BY period_ends_at FOR UPDATE
  LOOP
    UPDATE public.counting_session_camera_outages
      SET ended_at = v_session.period_ends_at
      WHERE session_id = v_session.id AND ended_at IS NULL;
    SELECT EXISTS (
      SELECT 1 FROM public.counting_session_camera_outages outage
      WHERE outage.session_id = v_session.id AND outage.started_at < v_session.period_ends_at
        AND coalesce(outage.ended_at, v_session.period_ends_at) > outage.started_at
    ) INTO v_has_outage;
    v_status := CASE
      WHEN v_session.initial_occupancy_completed_at IS NULL THEN 'INCOMPLETE'
      WHEN v_session.missing_total = 0 THEN 'COMPLETE'
      ELSE 'MISSING'
    END;
    UPDATE public.counting_sessions
    SET status = v_status, camera_incomplete = camera_incomplete OR v_has_outage,
        final_inside_total = CASE WHEN initial_occupancy_completed_at IS NOT NULL THEN inside_total ELSE NULL END,
        ended_at = v_session.period_ends_at,
        completed_at = CASE WHEN v_status = 'COMPLETE' THEN v_session.period_ends_at ELSE NULL END,
        updated_at = clock_timestamp()
    WHERE id = v_session.id AND status = 'ONGOING';
    IF FOUND THEN
      IF v_status = 'INCOMPLETE' THEN
        INSERT INTO public.notifications(
          user_id, type, title, description, message, priority, severity,
          link, related_type, related_id, event_key, read, is_read
        ) VALUES (
          v_session.user_id, 'Camera Counting', 'Hindi kumpleto ang bilang ng CCTV',
          'Hindi nakumpleto ang paunang camera scan. Hindi maaasahang bilang ng kulang ang sesyon; pakisuri ang kulungan.',
          'Hindi naitala ang paunang occupancy scan bago matapos ang panahon ng pagbibilang.',
          'Warning', 'warning', '/livestock-monitoring', 'camera_counting', v_session.id::text,
          'camera-count-incomplete:' || v_session.id::text, false, false
        ) ON CONFLICT (user_id, event_key) WHERE event_key IS NOT NULL DO NOTHING;
      ELSIF v_status = 'MISSING' THEN
        INSERT INTO public.notifications(
          user_id, type, title, description, message, priority, severity,
          link, related_type, related_id, event_key, read, is_read
        ) VALUES (
          v_session.user_id, 'Camera Counting',
          CASE WHEN v_has_outage THEN 'Bilang na kailangang beripikahin' ELSE 'May kulang sa bilang ngayong gabi' END,
          format('May %s kambing at %s tupa na hindi naitala na nasa kulungan sa pagtatapos ng sesyon.%s',
            v_session.missing_goats, v_session.missing_sheep,
            CASE WHEN v_has_outage THEN ' May camera interruption kaya maaaring hindi kumpleto ang bilang; beripikahin muna ang mga hayop sa kulungan.' ELSE '' END),
          format('Expected: %s. Nasa kulungan: %s.', v_session.required_total, v_session.inside_total),
          'Warning', 'warning', '/livestock-monitoring', 'camera_counting', v_session.id::text,
          'camera-count-missing:' || v_session.id::text, false, false
        ) ON CONFLICT (user_id, event_key) WHERE event_key IS NOT NULL DO NOTHING;
      ELSE
        INSERT INTO public.notifications(
          user_id, type, title, description, message, priority, severity,
          link, related_type, related_id, event_key, read, is_read
        ) VALUES (
          v_session.user_id, 'Camera Counting',
          CASE WHEN v_has_outage THEN 'Kumpleto ang bilang; may camera interruption' ELSE 'Kumpleto ang bilang ngayong gabi' END,
          CASE WHEN v_has_outage THEN 'Naabot ang expected count, pero may camera interruption. Maaaring hindi kumpleto ang tala.'
               ELSE 'Nasa kulungan ang lahat ng inaasahang kambing at tupa.' END,
          format('Expected: %s. Nasa kulungan: %s.', v_session.required_total, v_session.inside_total),
          CASE WHEN v_has_outage THEN 'Warning' ELSE 'Normal' END,
          CASE WHEN v_has_outage THEN 'warning' ELSE 'normal' END,
          '/livestock-monitoring', 'camera_counting', v_session.id::text,
          'camera-count-complete:' || v_session.id::text, false, false
        ) ON CONFLICT (user_id, event_key) WHERE event_key IS NOT NULL DO NOTHING;
      END IF;
      v_count := v_count + 1;
    END IF;
  END LOOP;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.record_camera_gateway_runtime_status(uuid, text, text, text, text, timestamptz, timestamptz, timestamptz, integer, integer, integer, integer, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.complete_camera_initial_occupancy_scan(uuid, uuid, jsonb, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_camera_gateway_runtime_status(uuid, text, text, text, text, timestamptz, timestamptz, timestamptz, integer, integer, integer, integer, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.complete_camera_initial_occupancy_scan(uuid, uuid, jsonb, text) TO service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;
