import { Router } from 'express';
import * as channels from '../channelService.js';

export const router = Router();

function handle(fn) {
  return async (req, res) => {
    try {
      await fn(req, res);
    } catch (err) {
      res.status(err.status || 500).json({ error: err.message });
    }
  };
}

router.get(
  '/mine',
  handle(async (req, res) => {
    res.json(await channels.listMyChannels(req.user.id));
  })
);

router.get(
  '/open',
  handle(async (req, res) => {
    res.json(await channels.listOpenChannels());
  })
);

router.post(
  '/',
  handle(async (req, res) => {
    const { name, isOpen } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'name is required' });
    }
    const channel = await channels.createChannel({
      name: name.trim(),
      isOpen: !!isOpen,
      ownerId: req.user.id,
    });
    res.status(201).json(channel);
  })
);

router.get(
  '/:id',
  handle(async (req, res) => {
    const channel = await channels.getChannel(req.params.id);
    if (!channel) return res.status(404).json({ error: 'not found' });
    const membership = await channels.getMembership(req.params.id, req.user.id);
    if (!membership) return res.status(403).json({ error: 'not a member' });
    const members = await channels.getMembers(req.params.id);
    const effective = await channels.resolveEffectiveChannel(req.params.id);
    res.json({ ...channel, members, effectiveChannel: effective });
  })
);

router.post(
  '/:id/join',
  handle(async (req, res) => {
    const channel = await channels.joinChannel(req.params.id, req.user.id);
    res.json(channel);
  })
);

router.post(
  '/join-by-frequency',
  handle(async (req, res) => {
    const { frequency } = req.body;
    const channel = await channels.joinByFrequency(frequency, req.user.id);
    res.json(channel);
  })
);

router.post(
  '/:id/merge',
  handle(async (req, res) => {
    const { targetChannelId, name } = req.body;
    if (!targetChannelId) return res.status(400).json({ error: 'targetChannelId is required' });
    const merged = await channels.mergeChannels(
      req.params.id,
      targetChannelId,
      req.user.id,
      name
    );
    res.status(201).json(merged);
  })
);

router.patch(
  '/:id/members/:userId/priority',
  handle(async (req, res) => {
    const { isPriority } = req.body;
    const member = await channels.setPriority(
      req.params.id,
      req.params.userId,
      !!isPriority,
      req.user.id
    );
    res.json(member);
  })
);
