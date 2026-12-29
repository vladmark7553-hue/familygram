create policy calls_read on realtime.messages for select to authenticated using (true);
create policy calls_send on realtime.messages for insert to authenticated with check (true);
