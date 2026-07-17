CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  keycloak_sub TEXT UNIQUE NOT NULL,
  username TEXT NOT NULL,
  email TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS channels (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  frequency NUMERIC(6,2) UNIQUE NOT NULL,
  is_open BOOLEAN NOT NULL DEFAULT false,
  owner_id UUID NOT NULL REFERENCES users(id),
  -- when set, this channel has been folded into a combined channel; its
  -- frequency stays locked forever and members are routed to the target room
  merged_into_id UUID REFERENCES channels(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS channel_members (
  channel_id UUID NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member',
  is_priority BOOLEAN NOT NULL DEFAULT false,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (channel_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_channels_open ON channels (is_open) WHERE merged_into_id IS NULL;
CREATE INDEX IF NOT EXISTS idx_channels_merged_into ON channels (merged_into_id);
CREATE INDEX IF NOT EXISTS idx_channel_members_user ON channel_members (user_id);
