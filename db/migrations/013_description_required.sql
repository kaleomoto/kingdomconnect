-- Every post needs a description again, events and projects included (file 05 follow-up).
-- Any event or project already saved without one takes its title as its description.
update posts p set content = e.title from post_events e where e.post_id = p.id and p.content = '';
update posts p set content = pr.title from post_projects pr where pr.post_id = p.id and p.content = '';
alter table posts drop constraint posts_content_check;
alter table posts add constraint posts_content_check check (char_length(content) between 1 and 5000);
