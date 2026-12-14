-- "Questions for the meeting": ids of ready questions the student picked (not text), at most 3.
-- bookings already has RLS on and no policies for anon/authenticated: only the server reads it.
alter table bookings add column if not exists question_ids text[] not null default '{}';
alter table bookings add constraint bookings_question_ids_max3 check (cardinality(question_ids) <= 3);
