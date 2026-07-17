import { query, pool } from './db.js';
import { generateUniqueFrequency, isValidFrequency } from './frequency.js';

export async function createChannel({ name, isOpen, ownerId }) {
  const frequency = await generateUniqueFrequency();
  const { rows } = await query(
    `INSERT INTO channels (name, frequency, is_open, owner_id)
     VALUES ($1, $2, $3, $4) RETURNING *`,
    [name, frequency, !!isOpen, ownerId]
  );
  const channel = rows[0];
  await query(
    `INSERT INTO channel_members (channel_id, user_id, role, is_priority)
     VALUES ($1, $2, 'owner', false)`,
    [channel.id, ownerId]
  );
  return channel;
}

export async function listMyChannels(userId) {
  const { rows } = await query(
    `SELECT c.*, cm.role, cm.is_priority AS my_priority,
            (SELECT count(*) FROM channel_members m WHERE m.channel_id = c.id) AS member_count
     FROM channels c
     JOIN channel_members cm ON cm.channel_id = c.id
     WHERE cm.user_id = $1
     ORDER BY c.created_at DESC`,
    [userId]
  );
  return rows;
}

export async function listOpenChannels() {
  const { rows } = await query(
    `SELECT c.*, (SELECT count(*) FROM channel_members m WHERE m.channel_id = c.id) AS member_count
     FROM channels c
     WHERE c.is_open = true AND c.merged_into_id IS NULL
     ORDER BY c.created_at DESC`
  );
  return rows;
}

export async function getChannel(channelId) {
  const { rows } = await query('SELECT * FROM channels WHERE id = $1', [channelId]);
  return rows[0] || null;
}

export async function getMembership(channelId, userId) {
  const { rows } = await query(
    'SELECT * FROM channel_members WHERE channel_id = $1 AND user_id = $2',
    [channelId, userId]
  );
  return rows[0] || null;
}

export async function getMembers(channelId) {
  const { rows } = await query(
    `SELECT u.id, u.username, cm.role, cm.is_priority
     FROM channel_members cm JOIN users u ON u.id = cm.user_id
     WHERE cm.channel_id = $1
     ORDER BY cm.joined_at ASC`,
    [channelId]
  );
  return rows;
}

// Follows merged_into_id chain to find the live room a channel's traffic
// actually flows through (a channel may have been folded into a combined one).
export async function resolveEffectiveChannel(channelId) {
  let current = await getChannel(channelId);
  if (!current) return null;
  const seen = new Set();
  while (current.merged_into_id) {
    if (seen.has(current.id)) throw new Error('merge cycle detected');
    seen.add(current.id);
    current = await getChannel(current.merged_into_id);
    if (!current) return null;
  }
  return current;
}

export async function joinChannel(channelId, userId) {
  const channel = await getChannel(channelId);
  if (!channel) throw Object.assign(new Error('channel not found'), { status: 404 });
  if (!channel.is_open) {
    throw Object.assign(new Error('channel is not open, you need an invite'), { status: 403 });
  }
  await query(
    `INSERT INTO channel_members (channel_id, user_id)
     VALUES ($1, $2) ON CONFLICT DO NOTHING`,
    [channelId, userId]
  );
  return channel;
}

export async function joinByFrequency(frequency, userId) {
  if (!isValidFrequency(frequency)) {
    throw Object.assign(new Error('invalid frequency format, expected NNN.NN'), { status: 400 });
  }
  const { rows } = await query('SELECT * FROM channels WHERE frequency = $1', [frequency]);
  const channel = rows[0];
  if (!channel) throw Object.assign(new Error('no channel on that frequency'), { status: 404 });
  return joinChannel(channel.id, userId);
}

export async function setPriority(channelId, targetUserId, isPriority, requesterId) {
  const requester = await getMembership(channelId, requesterId);
  if (!requester || requester.role !== 'owner') {
    throw Object.assign(new Error('only the channel owner can set priority'), { status: 403 });
  }
  const { rows } = await query(
    `UPDATE channel_members SET is_priority = $1
     WHERE channel_id = $2 AND user_id = $3 RETURNING *`,
    [isPriority, channelId, targetUserId]
  );
  if (!rows[0]) throw Object.assign(new Error('member not found'), { status: 404 });
  return rows[0];
}

// Combines two channels into one new channel with its own fresh frequency.
// The source channels are NOT deleted: their frequencies stay locked forever,
// and devices/users still tuned to them are transparently routed into the
// new combined room (see resolveEffectiveChannel).
export async function mergeChannels(channelAId, channelBId, requesterId, name) {
  if (channelAId === channelBId) {
    throw Object.assign(new Error('cannot merge a channel with itself'), { status: 400 });
  }
  const [a, b] = await Promise.all([getChannel(channelAId), getChannel(channelBId)]);
  if (!a || !b) throw Object.assign(new Error('channel not found'), { status: 404 });
  if (a.merged_into_id || b.merged_into_id) {
    throw Object.assign(new Error('one of these channels is already merged elsewhere'), {
      status: 409,
    });
  }
  const [memA, memB] = await Promise.all([
    getMembership(channelAId, requesterId),
    getMembership(channelBId, requesterId),
  ]);
  if (memA?.role !== 'owner' || memB?.role !== 'owner') {
    throw Object.assign(
      new Error('you must own both channels to merge them'),
      { status: 403 }
    );
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const frequency = await generateUniqueFrequency();
    const mergedName = name || `${a.name} + ${b.name}`;
    const { rows } = await client.query(
      `INSERT INTO channels (name, frequency, is_open, owner_id)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [mergedName, frequency, a.is_open || b.is_open, requesterId]
    );
    const merged = rows[0];

    await client.query(
      `INSERT INTO channel_members (channel_id, user_id, role, is_priority)
       SELECT $1, user_id, role, is_priority FROM channel_members WHERE channel_id IN ($2, $3)
       ON CONFLICT (channel_id, user_id) DO UPDATE SET is_priority = EXCLUDED.is_priority OR channel_members.is_priority`,
      [merged.id, channelAId, channelBId]
    );
    await client.query(
      `INSERT INTO channel_members (channel_id, user_id, role, is_priority)
       VALUES ($1, $2, 'owner', false) ON CONFLICT (channel_id, user_id) DO UPDATE SET role = 'owner'`,
      [merged.id, requesterId]
    );

    await client.query('UPDATE channels SET merged_into_id = $1 WHERE id IN ($2, $3)', [
      merged.id,
      channelAId,
      channelBId,
    ]);

    await client.query('COMMIT');
    return merged;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
