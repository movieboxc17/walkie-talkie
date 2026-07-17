import { WebSocketServer } from 'ws';
import { URL } from 'node:url';
import { authenticate } from '../auth.js';
import { getMembership, resolveEffectiveChannel } from '../channelService.js';

// roomId -> { members: Map<ws, {userId, username, isPriority}>, currentSpeaker: {userId, username, isPriority, ws} | null }
const rooms = new Map();

function getRoom(roomId) {
  if (!rooms.has(roomId)) {
    rooms.set(roomId, { members: new Map(), currentSpeaker: null });
  }
  return rooms.get(roomId);
}

function broadcast(room, payload, exclude) {
  const data = JSON.stringify(payload);
  for (const ws of room.members.keys()) {
    if (ws !== exclude && ws.readyState === ws.OPEN) ws.send(data);
  }
}

function rosterPayload(room) {
  return {
    type: 'roster',
    members: [...room.members.values()].map((m) => ({
      userId: m.userId,
      username: m.username,
      isPriority: m.isPriority,
    })),
    speaking: room.currentSpeaker
      ? {
          userId: room.currentSpeaker.userId,
          username: room.currentSpeaker.username,
          isPriority: room.currentSpeaker.isPriority,
        }
      : null,
  };
}

function handleStartTalk(room, self) {
  const speaker = room.currentSpeaker;
  if (speaker && speaker.userId === self.userId) {
    self.ws.send(JSON.stringify({ type: 'floor_granted' }));
    return;
  }
  if (speaker && !self.isPriority) {
    self.ws.send(JSON.stringify({ type: 'floor_denied', reason: 'channel_busy' }));
    return;
  }
  if (speaker && self.isPriority && !speaker.isPriority) {
    // priority speaker preempts a regular speaker
    speaker.ws.send(JSON.stringify({ type: 'force_stop', reason: 'preempted_by_priority' }));
    broadcast(room, { type: 'speaking_stopped', userId: speaker.userId });
  } else if (speaker && self.isPriority && speaker.isPriority && speaker.userId !== self.userId) {
    // two priority speakers contend: first one holding the floor keeps it
    self.ws.send(JSON.stringify({ type: 'floor_denied', reason: 'priority_busy' }));
    return;
  }
  room.currentSpeaker = self;
  self.ws.send(JSON.stringify({ type: 'floor_granted' }));
  broadcast(
    room,
    { type: 'speaking_started', userId: self.userId, username: self.username, isPriority: self.isPriority },
    self.ws
  );
}

function handleStopTalk(room, self) {
  if (room.currentSpeaker && room.currentSpeaker.userId === self.userId) {
    room.currentSpeaker = null;
    broadcast(room, { type: 'speaking_stopped', userId: self.userId });
  }
}

function leaveRoom(room, ws) {
  const self = room.members.get(ws);
  room.members.delete(ws);
  if (self && room.currentSpeaker && room.currentSpeaker.userId === self.userId) {
    room.currentSpeaker = null;
    broadcast(room, { type: 'speaking_stopped', userId: self.userId });
  }
  if (self) broadcast(room, { type: 'roster', ...rosterPayload(room) });
}

export function attachWsServer(httpServer) {
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (req, socket, head) => {
    const { pathname } = new URL(req.url, 'http://localhost');
    if (pathname !== '/ws') {
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
  });

  wss.on('connection', async (ws, req) => {
    const url = new URL(req.url, 'http://localhost');
    const token = url.searchParams.get('token');
    const channelId = url.searchParams.get('channelId');

    let user, membership, effective;
    try {
      if (!token || !channelId) throw new Error('token and channelId are required');
      user = await authenticate(token);
      membership = await getMembership(channelId, user.id);
      if (!membership) throw new Error('not a member of this channel');
      effective = await resolveEffectiveChannel(channelId);
      if (!effective) throw new Error('channel not found');
    } catch (err) {
      ws.send(JSON.stringify({ type: 'error', message: err.message }));
      ws.close();
      return;
    }

    const room = getRoom(effective.id);
    const self = {
      ws,
      userId: user.id,
      username: user.username,
      isPriority: membership.is_priority,
    };
    room.members.set(ws, self);
    ws.send(JSON.stringify({ type: 'joined', roomId: effective.id, roomName: effective.name }));
    broadcast(room, rosterPayload(room));
    ws.send(JSON.stringify(rosterPayload(room)));

    ws.on('message', (data, isBinary) => {
      if (isBinary) {
        if (room.currentSpeaker && room.currentSpeaker.ws === ws) {
          for (const other of room.members.keys()) {
            if (other !== ws && other.readyState === other.OPEN) other.send(data, { binary: true });
          }
        }
        return;
      }
      let msg;
      try {
        msg = JSON.parse(data.toString());
      } catch {
        return;
      }
      if (msg.type === 'start_talk') handleStartTalk(room, self);
      else if (msg.type === 'stop_talk') handleStopTalk(room, self);
    });

    ws.on('close', () => leaveRoom(room, ws));
  });

  return wss;
}
