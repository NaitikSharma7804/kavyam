-- ============================================================================
-- Funkaar Events (Vivekanand Auditorium MIT-WPU Kothrud Pune) - Initial Schema
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. PROFILES (extends auth.users with role: 'user' | 'admin')
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT,
  full_name TEXT,
  phone TEXT,
  college TEXT,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Automatically create profile row on user signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', '')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Helper to check admin role safely
CREATE OR REPLACE FUNCTION public.is_admin(check_user_id UUID DEFAULT auth.uid())
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = check_user_id AND role = 'admin'
  );
$$;

-- 2. EVENTS
CREATE TABLE IF NOT EXISTS public.events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  subtitle TEXT,
  performer_name TEXT NOT NULL,
  performer_bio TEXT,
  venue TEXT NOT NULL DEFAULT 'Vivekanand Auditorium MIT-WPU Kothrud Pune',
  venue_address TEXT DEFAULT 'Vivekanand Auditorium MIT-WPU Kothrud Pune',
  event_date TIMESTAMPTZ NOT NULL,
  doors_open_label TEXT DEFAULT '5:45 PM IST',
  early_bird_cutoff TIMESTAMPTZ,
  early_bird_limit INTEGER NOT NULL DEFAULT 200 CHECK (early_bird_limit >= 0),
  early_bird_price INTEGER NOT NULL DEFAULT 400 CHECK (early_bird_price >= 0),
  max_seats_per_booking INTEGER NOT NULL DEFAULT 6 CHECK (max_seats_per_booking BETWEEN 1 AND 20),
  seat_lock_seconds INTEGER NOT NULL DEFAULT 480 CHECK (seat_lock_seconds BETWEEN 60 AND 1800),
  convenience_fee_per_seat INTEGER NOT NULL DEFAULT 0 CHECK (convenience_fee_per_seat >= 0),
  bookings_open BOOLEAN NOT NULL DEFAULT TRUE,
  banner_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. SEAT TIERS (configurable pricing tiers per event)
CREATE TABLE IF NOT EXISTS public.seat_tiers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  tier_key TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  early_bird_price INTEGER NOT NULL DEFAULT 400 CHECK (early_bird_price >= 0),
  regular_price INTEGER NOT NULL DEFAULT 500 CHECK (regular_price >= 0),
  color TEXT NOT NULL DEFAULT '#e6b85c',
  sort_order INTEGER NOT NULL DEFAULT 1,
  UNIQUE (event_id, tier_key)
);

-- 4. SEATS (driven by /config/seatMatrix.json)
CREATE TABLE IF NOT EXISTS public.seats (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  row_label TEXT NOT NULL,
  seat_number INTEGER NOT NULL,
  label TEXT NOT NULL,
  tier_key TEXT NOT NULL,
  col_index INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'locked', 'booked', 'blocked')),
  locked_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  locked_session_id TEXT,
  locked_until TIMESTAMPTZ,
  price_override INTEGER CHECK (price_override IS NULL OR price_override >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (event_id, label)
);

CREATE INDEX IF NOT EXISTS idx_seats_event_status ON public.seats(event_id, status);
CREATE INDEX IF NOT EXISTS idx_seats_locked_until ON public.seats(locked_until) WHERE status = 'locked';
CREATE INDEX IF NOT EXISTS idx_seats_locked_session ON public.seats(locked_session_id) WHERE status = 'locked';

-- 5. BOOKINGS
CREATE TABLE IF NOT EXISTS public.bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_code TEXT UNIQUE NOT NULL,
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE RESTRICT,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  attendee_name TEXT NOT NULL,
  attendee_email TEXT NOT NULL,
  attendee_phone TEXT NOT NULL,
  attendee_college TEXT NOT NULL,
  attendee_roll_no TEXT,
  subtotal_amount INTEGER NOT NULL CHECK (subtotal_amount >= 0),
  convenience_fee INTEGER NOT NULL DEFAULT 0 CHECK (convenience_fee >= 0),
  total_amount INTEGER NOT NULL CHECK (total_amount >= 0),
  seat_count INTEGER NOT NULL CHECK (seat_count > 0),
  seat_labels TEXT[] NOT NULL,
  pricing_tier_label TEXT NOT NULL DEFAULT 'Early Bird',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'failed', 'cancelled', 'refunded')),
  payment_provider TEXT NOT NULL DEFAULT 'razorpay',
  razorpay_order_id TEXT UNIQUE,
  razorpay_payment_id TEXT UNIQUE,
  razorpay_signature TEXT,
  qr_token TEXT UNIQUE NOT NULL,
  lock_session_id TEXT,
  email_sent BOOLEAN NOT NULL DEFAULT FALSE,
  checked_in BOOLEAN NOT NULL DEFAULT FALSE,
  checked_in_at TIMESTAMPTZ,
  checked_in_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  refund_id TEXT,
  refunded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bookings_user_id ON public.bookings(user_id);
CREATE INDEX IF NOT EXISTS idx_bookings_email ON public.bookings(attendee_email);
CREATE INDEX IF NOT EXISTS idx_bookings_event_status ON public.bookings(event_id, status);
CREATE INDEX IF NOT EXISTS idx_bookings_qr_token ON public.bookings(qr_token);

-- 6. BOOKING SEATS (join table with partial unique index to absolutely forbid double-booking)
CREATE TABLE IF NOT EXISTS public.booking_seats (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  seat_id UUID NOT NULL REFERENCES public.seats(id) ON DELETE RESTRICT,
  seat_label TEXT NOT NULL,
  unit_price INTEGER NOT NULL CHECK (unit_price >= 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (booking_id, seat_id)
);

-- Critical invariant: a seat can have at most ONE active booking_seats row at any time
CREATE UNIQUE INDEX IF NOT EXISTS idx_booking_seats_one_active_per_seat
  ON public.booking_seats(seat_id)
  WHERE is_active = TRUE;

-- 7. WEBHOOK EVENTS (for payment webhook idempotency)
CREATE TABLE IF NOT EXISTS public.webhook_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider TEXT NOT NULL DEFAULT 'razorpay',
  provider_event_id TEXT UNIQUE NOT NULL,
  event_type TEXT NOT NULL,
  payload JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'processed',
  processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. CHECKINS (audit log for QR gate scans)
CREATE TABLE IF NOT EXISTS public.checkins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  scanned_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  scan_result TEXT NOT NULL CHECK (scan_result IN ('valid', 'already_used', 'invalid', 'cancelled')),
  notes TEXT,
  scanned_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seat_tiers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.booking_seats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.checkins ENABLE ROW LEVEL SECURITY;

-- Profiles policies
DROP POLICY IF EXISTS "Users can read own profile" ON public.profiles;
CREATE POLICY "Users can read own profile"
  ON public.profiles FOR SELECT
  USING (auth.uid() = id OR public.is_admin());

DROP POLICY IF EXISTS "Users can update own non-role fields" ON public.profiles;
CREATE POLICY "Users can update own non-role fields"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND role = (SELECT role FROM public.profiles WHERE id = auth.uid())
  );

-- Events, Seat Tiers, Seats: public read, admin write
DROP POLICY IF EXISTS "Public can read events" ON public.events;
CREATE POLICY "Public can read events"
  ON public.events FOR SELECT
  USING (TRUE);

DROP POLICY IF EXISTS "Admins can manage events" ON public.events;
CREATE POLICY "Admins can manage events"
  ON public.events FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Public can read seat tiers" ON public.seat_tiers;
CREATE POLICY "Public can read seat tiers"
  ON public.seat_tiers FOR SELECT
  USING (TRUE);

DROP POLICY IF EXISTS "Admins can manage seat tiers" ON public.seat_tiers;
CREATE POLICY "Admins can manage seat tiers"
  ON public.seat_tiers FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Public can read seats" ON public.seats;
CREATE POLICY "Public can read seats"
  ON public.seats FOR SELECT
  USING (TRUE);

DROP POLICY IF EXISTS "Admins can manage seats" ON public.seats;
CREATE POLICY "Admins can manage seats"
  ON public.seats FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Bookings & Booking Seats: user reads own, admin reads/manages all
DROP POLICY IF EXISTS "Users can read own bookings" ON public.bookings;
CREATE POLICY "Users can read own bookings"
  ON public.bookings FOR SELECT
  USING (
    auth.uid() = user_id
    OR LOWER(attendee_email) = LOWER(COALESCE(auth.jwt()->>'email', ''))
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "Admins can manage bookings" ON public.bookings;
CREATE POLICY "Admins can manage bookings"
  ON public.bookings FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Users can read own booking seats" ON public.booking_seats;
CREATE POLICY "Users can read own booking seats"
  ON public.booking_seats FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.bookings b
      WHERE b.id = booking_seats.booking_id
      AND (
        b.user_id = auth.uid()
        OR LOWER(b.attendee_email) = LOWER(COALESCE(auth.jwt()->>'email', ''))
        OR public.is_admin()
      )
    )
  );

-- Checkins: admin only
DROP POLICY IF EXISTS "Admins can manage checkins" ON public.checkins;
CREATE POLICY "Admins can manage checkins"
  ON public.checkins FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Backfill profiles for any auth.users created before this migration
INSERT INTO public.profiles (id, email, full_name)
SELECT
  id,
  email,
  COALESCE(raw_user_meta_data->>'full_name', raw_user_meta_data->>'name', '')
FROM auth.users
ON CONFLICT (id) DO NOTHING;

-- ============================================================================
-- REALTIME PUBLICATION
-- ============================================================================
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'seats'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.seats;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'events'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.events;
  END IF;
END $$;

-- ============================================================================
-- ATOMIC SERVER FUNCTIONS (SECURITY DEFINER)
-- ============================================================================

-- 1. Release expired seat locks lazily or on schedule
CREATE OR REPLACE FUNCTION public.release_expired_locks(p_event_id UUID DEFAULT NULL)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  released_count INTEGER;
BEGIN
  UPDATE public.seats
  SET status = 'available',
      locked_by = NULL,
      locked_session_id = NULL,
      locked_until = NULL,
      updated_at = NOW()
  WHERE status = 'locked'
    AND locked_until IS NOT NULL
    AND locked_until < NOW()
    AND (p_event_id IS NULL OR event_id = p_event_id);

  GET DIAGNOSTICS released_count = ROW_COUNT;
  RETURN released_count;
END;
$$;

-- 2. Atomic seat locking with deadlock-free ordering & hoarding limit
CREATE OR REPLACE FUNCTION public.lock_seats(
  p_event_id UUID,
  p_seat_ids UUID[],
  p_session_id TEXT,
  p_user_id UUID DEFAULT NULL,
  p_lock_seconds INTEGER DEFAULT 480,
  p_max_seats INTEGER DEFAULT 6
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_seat RECORD;
  v_conflicts TEXT[] := ARRAY[]::TEXT[];
  v_locked_until TIMESTAMPTZ := NOW() + make_interval(secs => p_lock_seconds);
  v_requested_count INTEGER;
  v_found_count INTEGER := 0;
  v_event_open BOOLEAN;
BEGIN
  v_requested_count := COALESCE(array_length(p_seat_ids, 1), 0);

  IF v_requested_count = 0 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'No seats selected.');
  END IF;

  IF v_requested_count > p_max_seats THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', format('You can book at most %s seats per transaction.', p_max_seats)
    );
  END IF;

  SELECT bookings_open INTO v_event_open
  FROM public.events
  WHERE id = p_event_id;

  IF v_event_open IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Event not found.');
  END IF;

  IF NOT v_event_open THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Bookings are currently closed for this event.');
  END IF;

  -- First clear any expired locks for this event
  PERFORM public.release_expired_locks(p_event_id);

  -- Release any previous seats locked by THIS exact session that are NOT in the new request
  UPDATE public.seats
  SET status = 'available',
      locked_by = NULL,
      locked_session_id = NULL,
      locked_until = NULL,
      updated_at = NOW()
  WHERE event_id = p_event_id
    AND status = 'locked'
    AND locked_session_id = p_session_id
    AND NOT (id = ANY(p_seat_ids));

  -- Lock rows in deterministic UUID order to avoid deadlocks
  FOR v_seat IN
    SELECT id, label, status, locked_session_id, locked_by, locked_until
    FROM public.seats
    WHERE event_id = p_event_id
      AND id = ANY(p_seat_ids)
    ORDER BY id
    FOR UPDATE
  LOOP
    v_found_count := v_found_count + 1;

    IF v_seat.status = 'booked' OR v_seat.status = 'blocked' THEN
      v_conflicts := array_append(v_conflicts, v_seat.label);
    ELSIF v_seat.status = 'locked' THEN
      IF v_seat.locked_until IS NOT NULL
         AND v_seat.locked_until > NOW()
         AND v_seat.locked_session_id IS DISTINCT FROM p_session_id
         AND (p_user_id IS NULL OR v_seat.locked_by IS DISTINCT FROM p_user_id)
      THEN
        v_conflicts := array_append(v_conflicts, v_seat.label);
      END IF;
    END IF;
  END LOOP;

  IF v_found_count <> v_requested_count THEN
    RETURN jsonb_build_object('ok', false, 'error', 'One or more selected seats do not exist.');
  END IF;

  IF array_length(v_conflicts, 1) > 0 THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', format('Seats %s are no longer available.', array_to_string(v_conflicts, ', ')),
      'conflicts', to_jsonb(v_conflicts)
    );
  END IF;

  -- Acquire locks on all requested seats
  UPDATE public.seats
  SET status = 'locked',
      locked_by = p_user_id,
      locked_session_id = p_session_id,
      locked_until = v_locked_until,
      updated_at = NOW()
  WHERE event_id = p_event_id
    AND id = ANY(p_seat_ids);

  RETURN jsonb_build_object(
    'ok', true,
    'lockedUntil', v_locked_until,
    'seatCount', v_requested_count
  );
END;
$$;

-- 3. Release locks explicitly (e.g., user cancels checkout or payment fails)
CREATE OR REPLACE FUNCTION public.release_session_locks(
  p_event_id UUID,
  p_session_id TEXT,
  p_seat_ids UUID[] DEFAULT NULL
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INTEGER;
BEGIN
  UPDATE public.seats
  SET status = 'available',
      locked_by = NULL,
      locked_session_id = NULL,
      locked_until = NULL,
      updated_at = NOW()
  WHERE event_id = p_event_id
    AND status = 'locked'
    AND locked_session_id = p_session_id
    AND (p_seat_ids IS NULL OR id = ANY(p_seat_ids));

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

-- 4. Confirm booking atomically on verified payment or webhook
CREATE OR REPLACE FUNCTION public.confirm_booking_atomic(
  p_booking_id UUID,
  p_razorpay_payment_id TEXT,
  p_razorpay_signature TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_booking RECORD;
  v_seat RECORD;
  v_conflict_labels TEXT[] := ARRAY[]::TEXT[];
BEGIN
  SELECT * INTO v_booking
  FROM public.bookings
  WHERE id = p_booking_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Booking not found.');
  END IF;

  -- Idempotent return if already confirmed
  IF v_booking.status = 'confirmed' THEN
    RETURN jsonb_build_object(
      'ok', true,
      'alreadyConfirmed', true,
      'bookingId', v_booking.id,
      'bookingCode', v_booking.booking_code
    );
  END IF;

  -- Lock all seats tied to this booking in deterministic order
  FOR v_seat IN
    SELECT s.id, s.label, s.status, s.locked_session_id, s.locked_until
    FROM public.seats s
    JOIN public.booking_seats bs ON bs.seat_id = s.id
    WHERE bs.booking_id = p_booking_id
    ORDER BY s.id
    FOR UPDATE
  LOOP
    IF v_seat.status = 'booked' OR v_seat.status = 'blocked' THEN
      v_conflict_labels := array_append(v_conflict_labels, v_seat.label);
    ELSIF v_seat.status = 'locked'
      AND v_seat.locked_until IS NOT NULL
      AND v_seat.locked_until > NOW()
      AND v_booking.lock_session_id IS NOT NULL
      AND v_seat.locked_session_id IS DISTINCT FROM v_booking.lock_session_id
    THEN
      v_conflict_labels := array_append(v_conflict_labels, v_seat.label);
    END IF;
  END LOOP;

  IF array_length(v_conflict_labels, 1) > 0 THEN
    UPDATE public.bookings
    SET status = 'failed',
        razorpay_payment_id = COALESCE(p_razorpay_payment_id, razorpay_payment_id),
        razorpay_signature = COALESCE(p_razorpay_signature, razorpay_signature),
        updated_at = NOW()
    WHERE id = p_booking_id;

    UPDATE public.booking_seats
    SET is_active = FALSE
    WHERE booking_id = p_booking_id;

    RETURN jsonb_build_object(
      'ok', false,
      'error', format('Seats %s were claimed by another transaction before payment settled.', array_to_string(v_conflict_labels, ', ')),
      'requiresRefund', true
    );
  END IF;

  -- Mark seats permanently booked and activate booking_seats
  UPDATE public.seats s
  SET status = 'booked',
      locked_by = NULL,
      locked_session_id = NULL,
      locked_until = NULL,
      updated_at = NOW()
  FROM public.booking_seats bs
  WHERE bs.booking_id = p_booking_id
    AND bs.seat_id = s.id;

  UPDATE public.booking_seats
  SET is_active = TRUE
  WHERE booking_id = p_booking_id;

  UPDATE public.bookings
  SET status = 'confirmed',
      razorpay_payment_id = COALESCE(p_razorpay_payment_id, razorpay_payment_id),
      razorpay_signature = COALESCE(p_razorpay_signature, razorpay_signature),
      updated_at = NOW()
  WHERE id = p_booking_id;

  RETURN jsonb_build_object(
    'ok', true,
    'alreadyConfirmed', false,
    'bookingId', v_booking.id,
    'bookingCode', v_booking.booking_code
  );
END;
$$;

-- ============================================================================
-- TABLE & FUNCTION GRANTS (required for Supabase API roles)
-- ============================================================================
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

GRANT SELECT ON public.events, public.seat_tiers, public.seats TO anon, authenticated;
GRANT SELECT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT ON public.bookings, public.booking_seats TO authenticated;

GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO anon, authenticated, service_role;

-- Optional scheduled cleanup via pg_cron (if enabled in Supabase Dashboard -> Extensions):
-- SELECT cron.schedule('release-expired-seat-locks', '* * * * *', $$SELECT public.release_expired_locks();$$);
