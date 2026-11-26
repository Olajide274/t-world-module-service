// Storage interfaces (mocked). Real SDK calls slot in behind the same methods:
//   ShortTermStore.upload({ buffer, filename, mimeType }) -> { url, publicId }
//   ShortTermStore.remove(publicId)
//   LongTermStore.put({ sourceUrl, key, mimeType })       -> { url, key }

const mockCloudinary = {
  async upload({ filename }) {
    const publicId = `tworld/${Date.now()}-${filename}`;
    return { publicId, url: `https://res.cloudinary.com/mock-cloud/raw/upload/${publicId}` };
  },
  async remove() {
    return true;
  },
};

const mockS3 = {
  async put({ key }) {
    return { key, url: `https://mock-bucket.s3.amazonaws.com/${key}` };
  },
};

export const shortTermStore = mockCloudinary;
export const longTermStore = mockS3;
