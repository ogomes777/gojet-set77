CREATE TABLE IF NOT EXISTS flow_runs (
  id uuid PRIMARY KEY,
  player_id uuid NOT NULL,
  seed bigint NOT NULL,
  mode text NOT NULL CHECK (mode IN ('flow','daily')),
  challenge_day date NOT NULL,
  ruleset smallint NOT NULL,
  issued_at timestamptz NOT NULL DEFAULT now(),
  submitted_at timestamptz,
  ip_hash text NOT NULL,
  name varchar(18),
  rider varchar(12),
  score integer,
  distance integer,
  coins integer,
  ticks integer,
  CHECK (score IS NULL OR score >= 0)
);
CREATE INDEX IF NOT EXISTS flow_runs_rate ON flow_runs(ip_hash, issued_at DESC);
CREATE INDEX IF NOT EXISTS flow_runs_ranking ON flow_runs(mode, challenge_day, score DESC) WHERE submitted_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS flow_runs_player ON flow_runs(player_id, score DESC) WHERE submitted_at IS NOT NULL;
