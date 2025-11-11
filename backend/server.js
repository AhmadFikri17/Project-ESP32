// server.js - Backend untuk ESP32 MongoDB Integration
require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const app = express();

// Middleware
app.use(cors({
  origin: '*',
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// =============================================
// MONGODB CONFIGURATION
// =============================================
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/esp32_smartwatch';

mongoose.connect(MONGODB_URI, {
  useNewUrlParser: true,
  useUnifiedTopology: true
})
.then(() => console.log('✅ Connected to MongoDB'))
.catch(err => console.error('❌ MongoDB connection error:', err));

// =============================================
// MONGOOSE SCHEMAS & MODELS
// =============================================

// Sensor Data Schema
const sensorDataSchema = new mongoose.Schema({
  temperature: { type: Number, required: true },
  humidity: { type: Number, required: true },
  animation_index: { type: Number, default: 0 },
  bluetooth_status: { type: String, default: 'OFF' },
  battery_percent: { type: Number, default: 0 },
  rtc_time: { type: String },
  nav_active: { type: Boolean, default: false },
  nav_distance: { type: String },
  nav_directions: { type: String },
  timestamp: { type: Date, default: Date.now }
}, {
  timestamps: true
});

const SensorData = mongoose.model('SensorData', sensorDataSchema);

// Device Config Schema
const deviceConfigSchema = new mongoose.Schema({
  device_id: { type: String, required: true, unique: true },
  device_name: { type: String, default: 'ESP32 SmartWatch' },
  wifi_ssid: String,
  animation_settings: {
    current_index: { type: Number, default: 0 },
    auto_cycle: { type: Boolean, default: false }
  },
  last_seen: { type: Date, default: Date.now }
}, {
  timestamps: true
});

const DeviceConfig = mongoose.model('DeviceConfig', deviceConfigSchema);

// Alert Schema
const alertSchema = new mongoose.Schema({
  alert_type: { type: String, required: true },
  message: { type: String, required: true },
  severity: { type: String, enum: ['info', 'warning', 'critical'], default: 'info' },
  value: mongoose.Schema.Types.Mixed,
  resolved: { type: Boolean, default: false },
  timestamp: { type: Date, default: Date.now }
});

const Alert = mongoose.model('Alert', alertSchema);

// =============================================
// API ROUTES
// =============================================

// Health Check
app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    mongodb: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    timestamp: new Date(),
    uptime: process.uptime()
  });
});

// Root endpoint
app.get('/', (req, res) => {
  res.json({
    message: 'ESP32 Smart Watch Backend API',
    version: '1.0.0',
    endpoints: {
      health: 'GET /api/health',
      sensorData: 'POST /api/sensor-data',
      latest: 'GET /api/sensor-data/latest',
      history: 'GET /api/sensor-data/history',
      stats: 'GET /api/sensor-data/stats',
      chart: 'GET /api/sensor-data/chart',
      cleanup: 'DELETE /api/sensor-data/cleanup',
      alerts: 'GET /api/alerts',
      deviceConfig: 'GET /api/device-config/:deviceId'
    }
  });
});

// ===== SENSOR DATA ENDPOINTS =====

// Save sensor data
app.post('/api/sensor-data', async (req, res) => {
  try {
    const sensorData = new SensorData(req.body);
    await sensorData.save();
    
    // Check for alerts
    await checkAndCreateAlerts(sensorData);
    
    res.status(201).json({ 
      success: true, 
      message: 'Data saved successfully',
      data: sensorData 
    });
  } catch (error) {
    console.error('Error saving sensor data:', error);
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

// Get latest sensor data
app.get('/api/sensor-data/latest', async (req, res) => {
  try {
    const latestData = await SensorData.findOne()
      .sort({ timestamp: -1 })
      .limit(1);
    
    res.json(latestData || {});
  } catch (error) {
    console.error('Error getting latest data:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get sensor data history
app.get('/api/sensor-data/history', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 100;
    const skip = parseInt(req.query.skip) || 0;
    const startDate = req.query.startDate;
    const endDate = req.query.endDate;
    
    let query = {};
    if (startDate && endDate) {
      query.timestamp = {
        $gte: new Date(startDate),
        $lte: new Date(endDate)
      };
    }
    
    const history = await SensorData.find(query)
      .sort({ timestamp: -1 })
      .limit(limit)
      .skip(skip);
    
    const total = await SensorData.countDocuments(query);
    
    res.json({
      data: history,
      pagination: {
        total,
        limit,
        skip,
        hasMore: total > (skip + limit)
      }
    });
  } catch (error) {
    console.error('Error getting history:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get statistics
app.get('/api/sensor-data/stats', async (req, res) => {
  try {
    const hours = parseInt(req.query.hours) || 24;
    const startTime = new Date(Date.now() - hours * 60 * 60 * 1000);
    
    const stats = await SensorData.aggregate([
      {
        $match: { timestamp: { $gte: startTime } }
      },
      {
        $group: {
          _id: null,
          avgTemp: { $avg: '$temperature' },
          minTemp: { $min: '$temperature' },
          maxTemp: { $max: '$temperature' },
          avgHumidity: { $avg: '$humidity' },
          minHumidity: { $min: '$humidity' },
          maxHumidity: { $max: '$humidity' },
          avgBattery: { $avg: '$battery_percent' },
          count: { $sum: 1 }
        }
      }
    ]);
    
    res.json(stats[0] || {});
  } catch (error) {
    console.error('Error getting stats:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get chart data for visualization
app.get('/api/sensor-data/chart', async (req, res) => {
  try {
    const hours = parseInt(req.query.hours) || 24;
    const interval = parseInt(req.query.interval) || 10;
    const startTime = new Date(Date.now() - hours * 60 * 60 * 1000);
    
    const chartData = await SensorData.aggregate([
      {
        $match: { timestamp: { $gte: startTime } }
      },
      {
        $group: {
          _id: {
            $toDate: {
              $subtract: [
                { $toLong: "$timestamp" },
                { $mod: [{ $toLong: "$timestamp" }, interval * 60 * 1000] }
              ]
            }
          },
          avgTemp: { $avg: '$temperature' },
          avgHumidity: { $avg: '$humidity' },
          avgBattery: { $avg: '$battery_percent' }
        }
      },
      {
        $sort: { _id: 1 }
      }
    ]);
    
    res.json(chartData);
  } catch (error) {
    console.error('Error getting chart data:', error);
    res.status(500).json({ error: error.message });
  }
});

// Delete old data
app.delete('/api/sensor-data/cleanup', async (req, res) => {
  try {
    const days = parseInt(req.query.days) || 30;
    const cutoffDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    
    const result = await SensorData.deleteMany({
      timestamp: { $lt: cutoffDate }
    });
    
    res.json({
      success: true,
      deletedCount: result.deletedCount,
      message: `Deleted data older than ${days} days`
    });
  } catch (error) {
    console.error('Error cleaning up data:', error);
    res.status(500).json({ error: error.message });
  }
});

// ===== DEVICE CONFIG ENDPOINTS =====

// Get device config
app.get('/api/device-config/:deviceId', async (req, res) => {
  try {
    const config = await DeviceConfig.findOne({ 
      device_id: req.params.deviceId 
    });
    
    if (!config) {
      return res.status(404).json({ 
        error: 'Device not found' 
      });
    }
    
    res.json(config);
  } catch (error) {
    console.error('Error getting device config:', error);
    res.status(500).json({ error: error.message });
  }
});

// Update device config
app.put('/api/device-config/:deviceId', async (req, res) => {
  try {
    const config = await DeviceConfig.findOneAndUpdate(
      { device_id: req.params.deviceId },
      { 
        ...req.body,
        last_seen: new Date()
      },
      { 
        new: true, 
        upsert: true 
      }
    );
    
    res.json({
      success: true,
      config
    });
  } catch (error) {
    console.error('Error updating device config:', error);
    res.status(500).json({ error: error.message });
  }
});

// ===== ALERTS ENDPOINTS =====

// Get alerts
app.get('/api/alerts', async (req, res) => {
  try {
    const resolved = req.query.resolved === 'true';
    const alerts = await Alert.find({ resolved })
      .sort({ timestamp: -1 })
      .limit(50);
    
    res.json(alerts);
  } catch (error) {
    console.error('Error getting alerts:', error);
    res.status(500).json({ error: error.message });
  }
});

// Mark alert as resolved
app.patch('/api/alerts/:alertId/resolve', async (req, res) => {
  try {
    const alert = await Alert.findByIdAndUpdate(
      req.params.alertId,
      { resolved: true },
      { new: true }
    );
    
    res.json({
      success: true,
      alert
    });
  } catch (error) {
    console.error('Error resolving alert:', error);
    res.status(500).json({ error: error.message });
  }
});

// =============================================
// HELPER FUNCTIONS
// =============================================

async function checkAndCreateAlerts(data) {
  const alerts = [];
  
  // High temperature alert
  if (data.temperature > 35) {
    alerts.push({
      alert_type: 'high_temp',
      message: `High temperature detected: ${data.temperature}°C`,
      severity: data.temperature > 40 ? 'critical' : 'warning',
      value: data.temperature
    });
  }
  
  // Low battery alert
  if (data.battery_percent < 20) {
    alerts.push({
      alert_type: 'low_battery',
      message: `Low battery: ${data.battery_percent}%`,
      severity: data.battery_percent < 10 ? 'critical' : 'warning',
      value: data.battery_percent
    });
  }
  
  // High humidity alert
  if (data.humidity > 80) {
    alerts.push({
      alert_type: 'high_humidity',
      message: `High humidity: ${data.humidity}%`,
      severity: 'warning',
      value: data.humidity
    });
  }
  
  // Save alerts
  if (alerts.length > 0) {
    try {
      await Alert.insertMany(alerts);
      console.log(`⚠️  ${alerts.length} alert(s) created`);
    } catch (error) {
      console.error('Error creating alerts:', error);
    }
  }
}

// =============================================
// ERROR HANDLING MIDDLEWARE
// =============================================

// 404 Handler
app.use((req, res) => {
  res.status(404).json({
    error: 'Endpoint not found',
    path: req.path,
    method: req.method
  });
});

// Error Handler
app.use((err, req, res, next) => {
  console.error('Server Error:', err);
  res.status(500).json({
    error: 'Internal server error',
    message: err.message
  });
});

// =============================================
// START SERVER
// =============================================
const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log('\n' + '='.repeat(50));
  console.log('🚀 ESP32 Smart Watch Backend Server');
  console.log('='.repeat(50));
  console.log(`📡 Server running on: http://localhost:${PORT}`);
  console.log(`🗄️  MongoDB: ${mongoose.connection.readyState === 1 ? '✅ Connected' : '⏳ Connecting...'}`);
  console.log('='.repeat(50));
  console.log('\n📊 Available API Endpoints:');
  console.log('   GET    /api/health');
  console.log('   POST   /api/sensor-data');
  console.log('   GET    /api/sensor-data/latest');
  console.log('   GET    /api/sensor-data/history');
  console.log('   GET    /api/sensor-data/stats');
  console.log('   GET    /api/sensor-data/chart');
  console.log('   DELETE /api/sensor-data/cleanup');
  console.log('   GET    /api/alerts');
  console.log('   PATCH  /api/alerts/:id/resolve');
  console.log('   GET    /api/device-config/:deviceId');
  console.log('   PUT    /api/device-config/:deviceId');
  console.log('\n' + '='.repeat(50));
  console.log('💡 Press Ctrl+C to stop\n');
});