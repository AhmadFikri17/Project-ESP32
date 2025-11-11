import React, { useState, useEffect } from 'react';
import './App.css';

const ESP32Dashboard = () => {
  const [data, setData] = useState({
    temperature: 0,
    humidity: 0,
    animation_index: 0,
    bluetooth_status: 'OFF',
    battery_percent: 0,
    rtc_time: '',
    nav_active: false,
    nav_distance: '',
    nav_directions: ''
  });
  
  const [history, setHistory] = useState([]);
  const [connectionStatus, setConnectionStatus] = useState('Disconnected');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [activeMenu, setActiveMenu] = useState('dashboard'); // 'dashboard', 'rtc', 'animation', 'navigation'
  const [selectedAnimation, setSelectedAnimation] = useState(0);

  // Configuration
  const ESP32_IP = '10.71.107.110';
  const API_URL = 'http://localhost:3000/api';

  // Fetch data from ESP32
  const fetchESP32Data = async () => {
    try {
      const response = await fetch(`http://${ESP32_IP}/api/data`);
      const espData = await response.json();
      setData(espData);
      setSelectedAnimation(espData.animation_index);
      setConnectionStatus('Connected');
      setError('');
      await saveToMongoDB(espData);
    } catch (err) {
      setConnectionStatus('Disconnected');
      setError('Failed to connect to ESP32');
      console.error('ESP32 fetch error:', err);
    }
  };

  const saveToMongoDB = async (espData) => {
    try {
      await fetch(`${API_URL}/sensor-data`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...espData,
          timestamp: new Date()
        })
      });
    } catch (err) {
      console.error('MongoDB save error:', err);
    }
  };

  const fetchHistory = async () => {
    try {
      const response = await fetch(`${API_URL}/sensor-data/history?limit=10`);
      const historyData = await response.json();
      setHistory(historyData.data || []);
    } catch (err) {
      console.error('History fetch error:', err);
    }
  };

  const handleAnimationChange = async (index) => {
    if (loading) return;
    
    setSelectedAnimation(index);
    setLoading(true);
    try {
      const response = await fetch(`http://${ESP32_IP}/api/animation`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `index=${index}`
      });
      if (response.ok) {
        await fetchESP32Data();
        setError('');
        alert(`Animation changed to: ${animations[index].name}`);
      }
    } catch (err) {
      setError('Failed to set animation');
      alert('Failed to change animation');
    } finally {
      setLoading(false);
    }
  };

  const setRTCTime = async () => {
    setLoading(true);
    const now = new Date();
    try {
      const params = new URLSearchParams({
        year: now.getFullYear().toString(),
        month: (now.getMonth() + 1).toString(),
        day: now.getDate().toString(),
        hour: now.getHours().toString(),
        minute: now.getMinutes().toString(),
        second: now.getSeconds().toString()
      });

      const response = await fetch(`http://${ESP32_IP}/api/rtc`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params.toString()
      });
      
      if (response.ok) {
        alert('RTC time synchronized successfully!');
        await fetchESP32Data();
        setError('');
      }
    } catch (err) {
      setError('Failed to set RTC time');
      alert('Failed to synchronize RTC time');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchESP32Data();
    fetchHistory();
    const interval = setInterval(() => {
      fetchESP32Data();
      fetchHistory();
    }, 5000);
    return () => clearInterval(interval);
  }, []);

  const animations = [
    { id: 0, name: 'Pens', frames: 123, description: 'Animasi PENS' },
    { id: 1, name: 'Muka Datar', frames: 39, description: 'Ekspresi wajah datar' },
    { id: 2, name: 'Muka Marah', frames: 39, description: 'Ekspresi wajah marah' },
    { id: 3, name: 'Muka Salting', frames: 39, description: 'Ekspresi wajah salting' }
  ];

  return (
    <div className="dashboard-container">
      {/* Top Navigation Bar */}
      <nav className="top-navbar">
        <div className="navbar-brand">
          <span className="brand-icon">⌚</span>
          <span className="brand-name">ESP32 Smart Watch</span>
        </div>
        <div className="navbar-menu">
          <button 
            className={`nav-item ${activeMenu === 'dashboard' ? 'active' : ''}`}
            onClick={() => setActiveMenu('dashboard')}
          >
            <span className="nav-icon">📊</span>
            <span className="nav-text">Dashboard</span>
          </button>
          <button 
            className={`nav-item ${activeMenu === 'rtc' ? 'active' : ''}`}
            onClick={() => setActiveMenu('rtc')}
          >
            <span className="nav-icon">🕐</span>
            <span className="nav-text">RTC Settings</span>
          </button>
          <button 
            className={`nav-item ${activeMenu === 'animation' ? 'active' : ''}`}
            onClick={() => setActiveMenu('animation')}
          >
            <span className="nav-icon">🎬</span>
            <span className="nav-text">Animation</span>
          </button>
          <button 
            className={`nav-item ${activeMenu === 'navigation' ? 'active' : ''}`}
            onClick={() => setActiveMenu('navigation')}
          >
            <span className="nav-icon">🧭</span>
            <span className="nav-text">Navigation</span>
          </button>
        </div>
        <div className={`status-indicator ${connectionStatus === 'Connected' ? 'connected' : 'disconnected'}`}>
          <span className="status-dot"></span>
          <span className="status-label">{connectionStatus}</span>
        </div>
      </nav>

      <div className="page-content">
        {/* Error Alert */}
        {error && (
          <div className="error-alert">
            <span className="error-icon">⚠️</span>
            <span>{error}</span>
            <button className="close-alert" onClick={() => setError('')}>✕</button>
          </div>
        )}

        {/* Dashboard Page */}
        {activeMenu === 'dashboard' && (
          <div className="page-section">
            <div className="page-header">
              <h1 className="page-title">Dashboard</h1>
              <p className="page-subtitle">Real-time monitoring of your ESP32 Smart Watch</p>
            </div>

            {/* Main Stats Grid */}
            <div className="stats-grid">
              <div className="stat-card temperature">
                <div className="stat-icon-wrapper">
                  <span className="stat-icon">🌡️</span>
                </div>
                <div className="stat-info">
                  <div className="stat-label">Temperature</div>
                  <div className="stat-value">{data.temperature.toFixed(1)}°C</div>
                </div>
              </div>

              <div className="stat-card humidity">
                <div className="stat-icon-wrapper">
                  <span className="stat-icon">💧</span>
                </div>
                <div className="stat-info">
                  <div className="stat-label">Humidity</div>
                  <div className="stat-value">{data.humidity.toFixed(1)}%</div>
                </div>
              </div>

              <div className="stat-card battery">
                <div className="stat-icon-wrapper">
                  <span className="stat-icon">🔋</span>
                </div>
                <div className="stat-info">
                  <div className="stat-label">Battery</div>
                  <div className="stat-value">{data.battery_percent}%</div>
                </div>
              </div>

              <div className={`stat-card bluetooth ${data.bluetooth_status === 'ON' ? 'active' : 'inactive'}`}>
                <div className="stat-icon-wrapper">
                  <span className="stat-icon">📶</span>
                </div>
                <div className="stat-info">
                  <div className="stat-label">Bluetooth</div>
                  <div className="stat-value">{data.bluetooth_status}</div>
                </div>
              </div>
            </div>

            {/* Info Cards */}
            <div className="info-cards-grid">
              <div className="info-card">
                <div className="info-card-header">
                  <span className="info-card-icon">🕐</span>
                  <h3>Current RTC Time</h3>
                </div>
                <div className="info-card-body">
                  <div className="rtc-display-large">{data.rtc_time || 'Not Set'}</div>
                </div>
              </div>

              <div className="info-card">
                <div className="info-card-header">
                  <span className="info-card-icon">🎬</span>
                  <h3>Active Animation</h3>
                </div>
                <div className="info-card-body">
                  <div className="animation-display">
                    <div className="anim-name-large">{animations[data.animation_index]?.name}</div>
                    <div className="anim-frames-large">{animations[data.animation_index]?.frames} frames</div>
                    <div className="anim-desc-large">{animations[data.animation_index]?.description}</div>
                  </div>
                </div>
              </div>
            </div>

            {/* History Table */}
            <div className="content-card">
              <div className="card-header-section">
                <h2 className="card-title">Data History (MongoDB)</h2>
                <p className="card-description">Recent sensor readings stored in database</p>
              </div>
              <div className="table-wrapper">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Timestamp</th>
                      <th>Temperature (°C)</th>
                      <th>Humidity (%)</th>
                      <th>Battery (%)</th>
                      <th>Bluetooth</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.length > 0 ? (
                      history.map((record, idx) => (
                        <tr key={idx}>
                          <td>{new Date(record.timestamp).toLocaleString()}</td>
                          <td>{record.temperature?.toFixed(1)}</td>
                          <td>{record.humidity?.toFixed(1)}</td>
                          <td>{record.battery_percent}</td>
                          <td>
                            <span className={`badge ${record.bluetooth_status === 'ON' ? 'badge-success' : 'badge-secondary'}`}>
                              {record.bluetooth_status}
                            </span>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan="5" style={{textAlign: 'center', padding: '40px', color: '#a0aec0'}}>
                          No data available
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* RTC Settings Page */}
        {activeMenu === 'rtc' && (
          <div className="page-section">
            <div className="page-header">
              <h1 className="page-title">RTC Settings</h1>
              <p className="page-subtitle">Configure Real-Time Clock synchronization</p>
            </div>

            <div className="content-card">
              <div className="rtc-settings-wrapper">
                <div className="rtc-current-section">
                  <div className="rtc-label-text">Current RTC Time</div>
                  <div className="rtc-time-display">{data.rtc_time || 'Not Set'}</div>
                </div>

                <div className="divider"></div>

                <div className="rtc-sync-section">
                  <h3 className="section-subtitle">Synchronize Time</h3>
                  <p className="section-description">
                    Click the button below to sync your ESP32's RTC with your device's current time. 
                    This will set the date and time on your smart watch.
                  </p>
                  <button 
                    onClick={setRTCTime} 
                    disabled={loading}
                    className="btn-primary-large"
                  >
                    {loading ? (
                      <>
                        <span className="spinner">⏳</span>
                        Synchronizing...
                      </>
                    ) : (
                      <>
                        <span>🔄</span>
                        Sync RTC Time Now
                      </>
                    )}
                  </button>
                  <div className="sync-info">
                    <div className="info-item">
                      <span className="info-label">Your Device Time:</span>
                      <span className="info-value">{new Date().toLocaleString()}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Animation Settings Page */}
        {activeMenu === 'animation' && (
          <div className="page-section">
            <div className="page-header">
              <h1 className="page-title">Animation Settings</h1>
              <p className="page-subtitle">Choose which animation to display on your smart watch</p>
            </div>

            <div className="content-card">
              <div className="animation-settings-wrapper">
                <div className="animation-info-box">
                  <div className="info-box-icon">💡</div>
                  <div className="info-box-content">
                    <h4>How it works</h4>
                    <p>Select one animation below. Only the selected animation will be displayed on your watch. The animation will loop continuously until you change it.</p>
                  </div>
                </div>

                <div className="current-animation-display">
                  <h3 className="section-subtitle">Currently Active</h3>
                  <div className="current-anim-card">
                    <div className="current-anim-icon">🎬</div>
                    <div className="current-anim-info">
                      <div className="current-anim-name">{animations[selectedAnimation]?.name}</div>
                      <div className="current-anim-details">
                        {animations[selectedAnimation]?.frames} frames • {animations[selectedAnimation]?.description}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="divider"></div>

                <h3 className="section-subtitle">Select Animation</h3>
                <div className="animation-grid">
                  {animations.map((anim) => (
                    <div 
                      key={anim.id} 
                      className={`animation-option ${selectedAnimation === anim.id ? 'selected' : ''} ${loading ? 'disabled' : ''}`}
                      onClick={() => !loading && handleAnimationChange(anim.id)}
                    >
                      <div className="animation-radio">
                        <input
                          type="radio"
                          id={`anim-${anim.id}`}
                          name="animation"
                          checked={selectedAnimation === anim.id}
                          onChange={() => {}}
                          disabled={loading}
                        />
                      </div>
                      <div className="animation-content">
                        <div className="animation-header">
                          <div className="animation-title">{anim.name}</div>
                          {selectedAnimation === anim.id && (
                            <span className="active-badge">✓ Active</span>
                          )}
                        </div>
                        <div className="animation-meta">
                          <span className="animation-frames-text">{anim.frames} frames</span>
                        </div>
                        <div className="animation-description">{anim.description}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Navigation Page */}
        {activeMenu === 'navigation' && (
          <div className="page-section">
            <div className="page-header">
              <h1 className="page-title">Navigation</h1>
              <p className="page-subtitle">GPS navigation status and directions</p>
            </div>

            <div className="content-card">
              <div className="navigation-wrapper">
                <div className="nav-status-card">
                  <div className="nav-status-header">
                    <span className="nav-status-icon">🧭</span>
                    <h3>Navigation Status</h3>
                  </div>
                  <div className={`nav-status-badge ${data.nav_active ? 'active' : 'inactive'}`}>
                    <span className="status-dot-large"></span>
                    {data.nav_active ? 'Navigation Active' : 'Navigation Inactive'}
                  </div>
                </div>

                {data.nav_active ? (
                  <>
                    <div className="nav-details-grid">
                      <div className="nav-detail-card">
                        <div className="nav-detail-icon">📍</div>
                        <div className="nav-detail-content">
                          <div className="nav-detail-label">Distance</div>
                          <div className="nav-detail-value">{data.nav_distance || 'N/A'}</div>
                        </div>
                      </div>

                      <div className="nav-detail-card">
                        <div className="nav-detail-icon">➡️</div>
                        <div className="nav-detail-content">
                          <div className="nav-detail-label">Directions</div>
                          <div className="nav-detail-value">{data.nav_directions || 'N/A'}</div>
                        </div>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="nav-inactive-message">
                    <div className="inactive-icon">🗺️</div>
                    <h3>No Active Navigation</h3>
                    <p>Start navigation on your device to see directions here</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ESP32Dashboard;