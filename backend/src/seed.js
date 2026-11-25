import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { connectDB } from './config/db.js';
import { User } from './models/User.js';
import { recordTransaction } from './services/reward.service.js';
import { TokenTransaction } from './models/TokenLedger.js';

const SEED_USERS = [
  { name: 'Admin', email: 'admin@tworld.test', password: 'Admin123!', role: 'admin' },
  { name: 'Alice', email: 'alice@tworld.test', password: 'Password123!', role: 'user' },
  { name: 'Bob', email: 'bob@tworld.test', password: 'Password123!', role: 'user' },
];

async function seed() {
  await connectDB(process.env.MONGO_URI);

  for (const { password, ...rest } of SEED_USERS) {
    const passwordHash = await bcrypt.hash(password, 10);
    await User.updateOne(
      { email: rest.email },
      { $set: { ...rest, passwordHash } },
      { upsert: true }
    );
    console.log(`Seeded: ${rest.email} (${rest.role})`);
  }

  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});