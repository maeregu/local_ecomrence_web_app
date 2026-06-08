import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { mkdir } from 'node:fs/promises';
import authRoutes from './routes/auth.js';
import productRoutes from './routes/products.js';
import cartRoutes from './routes/cart.js';
import orderRoutes from './routes/orders.js';
import vendorRoutes from './routes/vendors.js';
import adminRoutes from './routes/admin.js';
import reviewRoutes from './routes/reviews.js';
import wishlistRoutes from './routes/wishlist.js';

await mkdir('uploads', { recursive: true });

const app = express();
const port = process.env.API_PORT || 4000;

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({ origin: process.env.CORS_ORIGIN?.split(',') || ['http://localhost:3000'] }));
app.use(express.json({ limit: '100kb' }));
app.use('/uploads', express.static('uploads'));
app.use(rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: true, legacyHeaders: false }));

app.get('/health', (_req, res) => res.json({ ok: true, service: 'mekelle-market-api' }));
app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/vendors', vendorRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api', reviewRoutes);
app.use('/api/wishlist', wishlistRoutes);

app.use((err, _req, res, _next) => {
  const status = err.status || 500;
  const message = status === 500 ? 'Something went wrong' : err.message;
  if (status === 500) console.error(err);
  res.status(status).json({ error: message });
});

app.listen(port, () => {
  console.log(`Mekelle Market API listening on :${port}`);
});
