create table opportunity_demand (
  request_id uuid primary key,
  interest text not null check (interest in ('it', 'engineering', 'medicine', 'education', 'creative', 'business', 'service', 'law')),
  kind opp_kind not null,
  time_preference text not null check (time_preference in ('any', 'after_school', 'weekend')),
  recorded_on date not null default current_date
);
create index opportunity_demand_by_date on opportunity_demand (recorded_on);
alter table opportunity_demand enable row level security;
revoke all on opportunity_demand from public, anon, authenticated;
