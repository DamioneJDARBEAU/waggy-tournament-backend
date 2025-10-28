// server.js - Tournament Backend API
// This is a simple Node.js/Express server for storing tournament data

const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true
}));
app.use(express.json({ limit: '50mb' })); // For team logos

// MongoDB Connection
mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/tournament', {
  useNewUrlParser: true,
  useUnifiedTopology: true
});

// Database Schema
const TournamentDataSchema = new mongoose.Schema({
  type: { type: String, required: true, unique: true }, // 'matches', 'teams', 'tournamentData'
  data: { type: mongoose.Schema.Types.Mixed, required: true },
  updatedAt: { type: Date, default: Date.now }
});

const TournamentData = mongoose.model('TournamentData', TournamentDataSchema);

// ==== API ROUTES ====

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'Tournament API is running' });
});

// Save data (matches, teams, or tournamentData)
app.post('/api/tournament/:dataType', async (req, res) => {
  try {
    const { dataType } = req.params;
    const data = req.body;

    // Validate dataType
    if (!['matches', 'teams', 'tournamentData'].includes(dataType)) {
      return res.status(400).json({ 
        error: 'Invalid data type. Must be matches, teams, or tournamentData' 
      });
    }

    // Validate data
    if (!data) {
      return res.status(400).json({ error: 'No data provided' });
    }

    // Update or create
    const result = await TournamentData.findOneAndUpdate(
      { type: dataType },
      { 
        data: data, 
        updatedAt: new Date() 
      },
      { 
        upsert: true, 
        new: true 
      }
    );

    res.json({ 
      success: true, 
      message: `${dataType} saved successfully`,
      updatedAt: result.updatedAt
    });

  } catch (error) {
    console.error('Save error:', error);
    res.status(500).json({ 
      error: 'Failed to save data', 
      details: error.message 
    });
  }
});

// Get all tournament data
app.get('/api/tournament/data', async (req, res) => {
  try {
    const [matches, teams, tournamentData] = await Promise.all([
      TournamentData.findOne({ type: 'matches' }),
      TournamentData.findOne({ type: 'teams' }),
      TournamentData.findOne({ type: 'tournamentData' })
    ]);

    res.json({
      matches: matches?.data || null,
      teams: teams?.data || null,
      tournamentData: tournamentData?.data || null,
      lastUpdate: {
        matches: matches?.updatedAt || null,
        teams: teams?.updatedAt || null,
        tournamentData: tournamentData?.updatedAt || null
      }
    });

  } catch (error) {
    console.error('Load error:', error);
    res.status(500).json({ 
      error: 'Failed to load data', 
      details: error.message 
    });
  }
});

// Get specific data type
app.get('/api/tournament/:dataType', async (req, res) => {
  try {
    const { dataType } = req.params;

    if (!['matches', 'teams', 'tournamentData'].includes(dataType)) {
      return res.status(400).json({ error: 'Invalid data type' });
    }

    const result = await TournamentData.findOne({ type: dataType });

    if (!result) {
      return res.status(404).json({ error: `No ${dataType} found` });
    }

    res.json({
      data: result.data,
      updatedAt: result.updatedAt
    });

  } catch (error) {
    console.error('Load error:', error);
    res.status(500).json({ error: 'Failed to load data' });
  }
});

// Reset all data (admin only - add authentication in production!)
app.delete('/api/tournament/reset', async (req, res) => {
  try {
    // TODO: Add authentication check here
    // if (!req.user || !req.user.isAdmin) {
    //   return res.status(403).json({ error: 'Unauthorized' });
    // }

    await TournamentData.deleteMany({});
    
    res.json({ 
      success: true, 
      message: 'All tournament data has been reset' 
    });

  } catch (error) {
    console.error('Reset error:', error);
    res.status(500).json({ error: 'Failed to reset data' });
  }
});

// Backup endpoint - returns all data as JSON
app.get('/api/tournament/backup', async (req, res) => {
  try {
    const allData = await TournamentData.find({});
    
    const backup = {
      backupDate: new Date(),
      data: {}
    };

    allData.forEach(item => {
      backup.data[item.type] = {
        data: item.data,
        updatedAt: item.updatedAt
      };
    });

    res.json(backup);

  } catch (error) {
    console.error('Backup error:', error);
    res.status(500).json({ error: 'Failed to create backup' });
  }
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('Error:', err);
  res.status(500).json({ 
    error: 'Internal server error',
    message: err.message 
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// Start server
app.listen(PORT, () => {
  console.log(`
  ╔════════════════════════════════════════╗
  ║   Tournament API Server Running        ║
  ║   Port: ${PORT}                        ║
  ║   MongoDB: ${mongoose.connection.readyState === 1 ? 'Connected ✓' : 'Connecting...'}     ║
  ╚════════════════════════════════════════╝
  `);
});

// Graceful shutdown
process.on('SIGINT', async () => {
  console.log('\nShutting down gracefully...');
  await mongoose.connection.close();
  process.exit(0);
});

module.exports = app;
