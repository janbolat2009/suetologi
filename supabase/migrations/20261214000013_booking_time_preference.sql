alter table bookings add column time_preference text
  check (time_preference in ('after_school', 'weekend'));
