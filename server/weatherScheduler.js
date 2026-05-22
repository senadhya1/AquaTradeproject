let cron;
try {
  cron = require('node-cron');
} catch (e) {
  console.warn('⚠️  node-cron not installed — scheduler disabled.');
  cron = null;
}
const axios = require('axios');
const notificationService = require('./notificationService');

// Map zones to coords (can be extended)
const ZONE_COORDS = {
  Negombo: { lat: 7.2149, lon: 79.8386 },
  Colombo: { lat: 6.9271, lon: 79.8612 },
  Galle: { lat: 6.0535, lon: 80.2210 },
  Trincomalee: { lat: 8.5874, lon: 81.2868 },
  Hambantota: { lat: 6.1213, lon: 81.1215 },
};

async function fetchWeather(coords) {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat}&longitude=${coords.lon}&current_weather=true&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_mean,sunrise,sunset&timezone=auto`;
  const res = await axios.get(url);
  return res.data;
}

function scheduleDaily(db) {
  if (!cron) {
    console.warn('⚠️  scheduleDaily skipped because cron is unavailable.');
    return;
  }

  // Run every day at 05:00 Sri Lanka time (UTC+5:30)
  // 5 AM SLT = 11:30 PM UTC previous day, so cron: '30 23 * * *'
  cron.schedule('30 23 * * *', async () => {
    try {
      console.log('🕔 Running daily weather notification job (5 AM Sri Lanka Time)');

      // Fetch distinct zones used in users
      const zonesRows = await new Promise((resolve, reject) => {
        db.query("SELECT DISTINCT zone FROM users WHERE zone IS NOT NULL", (err, rows) => err ? reject(err) : resolve(rows));
      });

      const zones = (zonesRows || []).map(r => r.zone).filter(Boolean);
      if (zones.length === 0) zones.push('Colombo');

      for (const zone of zones) {
        const coords = ZONE_COORDS[zone] || ZONE_COORDS['Colombo'];
        const weather = await fetchWeather(coords);
        if (!weather || !weather.current_weather) continue;

        const cw = weather.current_weather;
        const temp = cw.temperature;
        const wind = cw.windspeed;
        const precip = (weather.daily && weather.daily.precipitation_probability_mean && weather.daily.precipitation_probability_mean[0]) || 0;
        const sunrise = weather.daily?.sunrise?.[0] || '';
        const sunset = weather.daily?.sunset?.[0] || '';

        // Simple safety level rules
        let safety = 'Safe';
        if (wind > 25 || precip > 60) safety = 'High Risk';
        else if (wind > 15 || precip > 30) safety = 'Moderate Risk';

        const title = `Today's Sea Forecast - ${zone}`;
        const body = `${safety} — ${temp}°C • Wind ${wind} km/h • Rain ${precip}%`;

        const payload = {
          notification: { title, body },
          data: {
            type: 'daily_weather',
            zone,
            temperature: String(temp),
            windSpeed: String(wind),
            precipitation: String(precip),
            sunrise: String(sunrise),
            sunset: String(sunset),
            safety,
            timestamp: String(Date.now()),
          },
        };

        // Send to topic "daily_zone_{zone}" and also to a global "all_users" topic
        const topic = `daily_zone_${zone.replace(/\s+/g, '_')}`;
        
        // Save to in-app notification inbox for all users in this zone
        try {
          db.query(
            'SELECT id FROM users WHERE zone = ?',
            [zone],
            (err, users) => {
              if (err) {
                console.warn('Failed to get users for zone:', err);
                return;
              }
              
              // Save notification for each user
              if (users && users.length > 0) {
                users.forEach(user => {
                  const insertSql = `
                    INSERT INTO user_notifications (user_id, type, title, description, navigation_route)
                    VALUES (?, 'weather', ?, ?, 'Weather')
                  `;
                  db.query(insertSql, [user.id, title, body], (err) => {
                    if (err) console.warn('Failed to save weather notification:', err);
                  });
                });
              }
            }
          );
        } catch (e) {
          console.warn('Failed to save weather notifications to database:', e);
        }
        
        try {
          if (notificationService && notificationService.admin && notificationService.admin.messaging) {
            const messaging = notificationService.admin.messaging();
            if (typeof messaging.sendToTopic === 'function') {
              await messaging.sendToTopic(topic, payload);
            } else {
              await messaging.send({ topic, notification: payload.notification, data: payload.data });
            }
            console.log(`📨 Sent daily weather to topic ${topic}`);
          } else {
            console.warn('FCM not available; skipping sending daily weather payload');
          }
        } catch (e) {
          console.warn('Failed to send daily to zone topic, sending to all_users instead', e.message);
          try {
            if (notificationService && notificationService.admin && notificationService.admin.messaging) {
              const messaging = notificationService.admin.messaging();
              if (typeof messaging.sendToTopic === 'function') await messaging.sendToTopic('all_users', payload);
              else await messaging.send({ topic: 'all_users', notification: payload.notification, data: payload.data });
            }
          } catch (e2) { console.error('Failed to send to all_users', e2); }
        }

        // Optionally store summary in DB (notifications history)
        try {
          const insertSql = `INSERT INTO notifications (buyer_id, fisherman_id, notification_type, title, description, related_id) VALUES (?, ?, 'price_update', ?, ?, NULL)`;
          // We'll insert a single system notification with buyer_id=0 and fisherman_id=0 to mark daily.
          db.query(insertSql, [0, 0, title, body], (err) => { if (err) console.warn('Failed to insert daily notification into DB', err); });
        } catch (e) { console.warn('Failed to store daily notification', e); }
      }

    } catch (err) {
      console.error('Daily weather job failed:', err);
    }
  }, { scheduled: true, timezone: 'Etc/UTC' });
}

module.exports = { scheduleDaily };
