import mongoose from 'mongoose';

const mediaSchema = new mongoose.Schema(
  {
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    originalName: String,
    mimeType: String,
    size: Number,
    storage: { type: String, enum: ['CLOUDINARY', 'S3'], required: true },
    url: { type: String, required: true },
    publicId: String, // Cloudinary reference
    s3Key: String,    // S3 reference after promotion
    status: { type: String, enum: ['SHORT_TERM', 'PROMOTED'], default: 'SHORT_TERM' },
    promotedAt: Date,
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: 'media_assets' }
);

export const Media = mongoose.model('Media', mediaSchema);
