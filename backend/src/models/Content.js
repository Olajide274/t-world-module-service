import mongoose from 'mongoose';

const contentSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    body: { type: String, required: true },
    tags: { type: [{ type: String, lowercase: true, trim: true }], default: [], index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: 'content_items' }
);

contentSchema.index({ title: 'text', body: 'text' }); // powers ?q= search
contentSchema.index({ createdAt: -1 });               // powers newest-first paging

export const Content = mongoose.model('Content', contentSchema);
