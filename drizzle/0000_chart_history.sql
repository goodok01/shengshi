CREATE TABLE chart_observations (
  board_key TEXT NOT NULL,
  period TEXT NOT NULL,
  source_id TEXT NOT NULL,
  title TEXT NOT NULL,
  source_url TEXT NOT NULL,
  source_date TEXT,
  fetched_at TEXT NOT NULL,
  growth_label TEXT,
  positions_json TEXT NOT NULL CHECK (json_type(positions_json) = 'array'),
  PRIMARY KEY (board_key, period)
);
--> statement-breakpoint
CREATE INDEX chart_observations_period ON chart_observations (period);
--> statement-breakpoint
CREATE TABLE chart_observation_artists (
  artist_key TEXT NOT NULL,
  board_key TEXT NOT NULL,
  period TEXT NOT NULL,
  PRIMARY KEY (artist_key, board_key, period),
  FOREIGN KEY (board_key, period) REFERENCES chart_observations (board_key, period) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX chart_observation_artists_board ON chart_observation_artists (board_key, period);
--> statement-breakpoint
CREATE TRIGGER chart_observation_artists_insert AFTER INSERT ON chart_observations
BEGIN
  INSERT OR IGNORE INTO chart_observation_artists (artist_key, board_key, period)
  SELECT credit.value, NEW.board_key, NEW.period
  FROM json_each(NEW.positions_json) AS position
  CROSS JOIN json_each(position.value, '$.artistKeys') AS credit;
END;
--> statement-breakpoint
CREATE TRIGGER chart_observation_artists_update AFTER UPDATE OF positions_json ON chart_observations
WHEN NEW.positions_json IS NOT OLD.positions_json
BEGIN
  DELETE FROM chart_observation_artists WHERE board_key = NEW.board_key AND period = NEW.period;
  INSERT OR IGNORE INTO chart_observation_artists (artist_key, board_key, period)
  SELECT credit.value, NEW.board_key, NEW.period
  FROM json_each(NEW.positions_json) AS position
  CROSS JOIN json_each(position.value, '$.artistKeys') AS credit;
END;
