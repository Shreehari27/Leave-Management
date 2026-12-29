import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { sequelize } from './config/database';
import referenceRoutes from './routes/reference.routes';
import leaveRequestRoutes from './routes/leaveRequest.routes';
import compOffRoutes from './routes/compoff.routes';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

// Health check
app.get('/health', async (_req, res) => {
  try {
    await sequelize.authenticate();
    res.json({ status: 'ok', database: 'connected' });
  } catch {
    res.status(500).json({ status: 'error', message: 'Database connection failed' });
  }
});

// API Routes
app.use('/api', referenceRoutes);
app.use('/api/leave-requests', leaveRequestRoutes);
app.use('/api/comp-offs', compOffRoutes);

async function start() {
  try {
    await sequelize.authenticate();
    console.log('Connected to Supabase via Sequelize.');
    app.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
}

start();
