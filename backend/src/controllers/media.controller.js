import { Media } from '../models/Media.js';
import { shortTermStore, longTermStore } from '../services/storage.service.js';

const httpError = (status, message) => Object.assign(new Error(message), { status });

export async function uploadMedia(req, res) {
  if (!req.file) throw httpError(400, 'No file uploaded (use form field "file")');
  const { buffer, originalname, mimetype, size } = req.file;

  const { url, publicId } = await shortTermStore.upload({
    buffer,
    filename: originalname,
    mimeType: mimetype,
  });

  const asset = await Media.create({
    ownerId: req.user.id,
    originalName: originalname,
    mimeType: mimetype,
    size,
    storage: 'CLOUDINARY',
    url,
    publicId,
    status: 'SHORT_TERM',
  });

  res.status(201).json(asset);
}

export async function promoteMedia(req, res) {
  const asset = await Media.findById(req.params.id);
  if (!asset) throw httpError(404, 'Media not found');
  if (asset.ownerId.toString() !== req.user.id && req.user.role !== 'admin') {
    throw httpError(403, 'Forbidden');
  }
  if (asset.status === 'PROMOTED') throw httpError(409, 'Already promoted');

  // Safe order: copy to S3 -> update DB -> delete from Cloudinary last
  const key = `media/${asset._id}-${asset.originalName}`;
  const { url } = await longTermStore.put({
    sourceUrl: asset.url,
    key,
    mimeType: asset.mimeType,
  });

  const oldPublicId = asset.publicId;
  asset.set({ storage: 'S3', url, s3Key: key, status: 'PROMOTED', promotedAt: new Date() });
  await asset.save();
  await shortTermStore.remove(oldPublicId);

  res.json(asset);
}

export async function listMedia(req, res) {
  const filter = req.user.role === 'admin' ? {} : { ownerId: req.user.id };
  const items = await Media.find(filter).sort({ createdAt: -1 }).limit(50);
  res.json({ items });
}
