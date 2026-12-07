import mongoose from 'mongoose';
import { initializeShop, models } from '../models/index.js';

export async function connectDatabase(uri) {
  if (!uri) throw new Error('Thiếu biến MONGODB_URI.');
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000, autoIndex: false, autoCreate: false });
  // MongoDB Atlas hỗ trợ transaction và các unique index dùng bởi nghiệp vụ.
  const topology = await mongoose.connection.db.admin().command({ hello: 1 });
  if (!topology.setName && topology.msg !== 'isdbgrid') {
    await mongoose.disconnect();
    throw new Error('MongoDB phải là replica set hoặc cụm Atlas hỗ trợ transaction.');
  }
  await Promise.all(models.map(Model => Model.createIndexes()));
  await initializeShop();
}
