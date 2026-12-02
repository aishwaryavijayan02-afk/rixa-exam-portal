-- ====================================================================
-- EXAM CELL NOTIFICATIONS (shared across devices)
-- Run once in Supabase: Dashboard -> SQL Editor -> New Query -> Paste & Run
-- Safe to re-run. Does not touch the existing `notifications` table or any
-- other table.
--
-- Each row is addressed to specific people (`recipients`, lower-case emails:
-- a staff member's own HOD and Dean, or the staff member a HOD / Dean acted
-- for) or roles (`recipient_roles`, e.g. SCRUTINIZER). The app shows a user
-- only the rows addressed to them.
-- ====================================================================

CREATE TABLE IF NOT EXISTS public.exam_notifications (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    type TEXT,
    related_to TEXT,
    recipients TEXT[] NOT NULL DEFAULT '{}',
    recipient_roles TEXT[] NOT NULL DEFAULT '{}',
    sender_email TEXT,
    -- Full app record (description, read-by list, ...).
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS exam_notifications_recipients_idx ON public.exam_notifications USING GIN (recipients);
CREATE INDEX IF NOT EXISTS exam_notifications_created_idx ON public.exam_notifications (created_at DESC);

CREATE OR REPLACE FUNCTION public.touch_exam_notifications_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = timezone('utc'::text, now());
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS exam_notifications_touch_updated_at ON public.exam_notifications;
CREATE TRIGGER exam_notifications_touch_updated_at
  BEFORE UPDATE ON public.exam_notifications
  FOR EACH ROW EXECUTE FUNCTION public.touch_exam_notifications_updated_at();

-- Same access model as the other Exam Cell tables (publishable key frontend).
ALTER TABLE public.exam_notifications DISABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.exam_notifications TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
