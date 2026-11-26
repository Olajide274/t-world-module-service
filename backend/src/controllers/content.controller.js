import { Content } from '../models/Content.js';

export async function createContent(req, res) {
  const item = await Content.create({ ...req.body, createdBy: req.user.id });
  res.status(201).json(item);
}

export async function listContent(req, res) {
  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(parseInt(req.query.limit) || 10, 50);

  const filter = {};
  if (req.query.tag) filter.tags = String(req.query.tag).toLowerCase();
  if (req.query.q) filter.$text = { $search: String(req.query.q) };

  const [items, total] = await Promise.all([
    Content.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
    Content.countDocuments(filter),
  ]);

  res.json({ page, limit, total, items });
}

export async function getContent(req, res) {
  const item = await Content.findById(req.params.id);
  if (!item) return res.status(404).json({ error: 'Content not found' });
  res.json(item);
}
