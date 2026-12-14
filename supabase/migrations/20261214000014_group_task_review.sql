alter table opportunities add column group_review boolean not null default false;
alter table opportunities add constraint opportunities_group_review_is_scheduled
  check (
    not group_review or (
      kind = 'micro_task' and org_id is not null and group_format = 'group'
      and starts_at is not null and capacity >= 2
      and coalesce(length(trim(task_brief)), 0) > 0
      and coalesce(length(trim(location_text)), 0) > 0
    )
  );
