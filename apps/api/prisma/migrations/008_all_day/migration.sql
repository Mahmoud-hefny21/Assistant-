-- All-day events (holidays, leave) sit alongside meetings instead of blocking the whole day.
ALTER TABLE "Item" DROP CONSTRAINT single_calendar;
ALTER TABLE "Item" ADD CONSTRAINT single_calendar EXCLUDE USING gist (tstzrange("start","end",'[)') WITH &&) WHERE (kind='event' AND state NOT IN ('cancelled','conflict') AND NOT (meta ? 'allDay'));
