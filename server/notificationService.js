let admin;
try {
  admin = require('firebase-admin');
} catch (e) {
  console.warn('⚠️  firebase-admin module not found — FCM disabled until installed.');
  admin = null;
}
const fs = require('fs');

let initialized = false;

function init(serviceAccountPath) {
  if (!admin) {
    console.warn('⚠️  Skipping Firebase init because firebase-admin is unavailable.');
    return false;
  }
  try {
    const keyPath = process.env.FIREBASE_SERVICE_ACCOUNT || serviceAccountPath || './aquatrade-firebase-key.json';
    if (!fs.existsSync(keyPath)) {
      console.warn('⚠️  Firebase service account file not found at', keyPath);
      return false;
    }
    const serviceAccount = require(keyPath);
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
    });
    initialized = true;
    console.log('✅ Firebase Admin initialized');
    return true;
  } catch (e) {
    console.error('Failed to init Firebase Admin:', e);
    return false;
  }
}

async function sendListingNotification(db, listing) {
  if (!initialized) return console.warn('FCM not initialized; skipping sendListingNotification');
  try {
    const { id, fisherman_id, fish_type, quantity_kg, unit_price, catch_zone, image_url } = listing;
    const topic = `fisherman_${fisherman_id}_followers`;

    // Get fisherman name
    const fishermanRes = await new Promise((resolve, reject) => {
      db.query('SELECT name FROM users WHERE id = ?', [fisherman_id], (err, rows) => err ? reject(err) : resolve(rows));
    });
    const fishermanName = fishermanRes && fishermanRes[0] ? fishermanRes[0].name : 'Fisherman';

    const title = `New Catch Available!`;
    const body = `${fishermanName} has listed ${fish_type} — ${quantity_kg}kg for Rs ${unit_price}`;

    const payload = {
      notification: {
        title,
        body,
        image: image_url || undefined,
      },
      data: {
        listingId: String(id),
        fishermanId: String(fisherman_id),
        navigationRoute: 'ListingDetail',
        timestamp: String(Date.now()),
      },
    };

    // Get all followers who should receive this notification
    const followers = await new Promise((resolve, reject) => {
      db.query('SELECT buyer_id FROM buyer_follows_fisherman WHERE fisherman_id = ?', [fisherman_id], (err, rows) => err ? reject(err) : resolve(rows));
    });

    // Save notification to in-app inbox for each follower
    if (followers && followers.length > 0) {
      for (const follower of followers) {
        await new Promise((resolve, reject) => {
          const insertSql = `
            INSERT INTO user_notifications (user_id, type, title, description, related_id, related_type, navigation_route)
            VALUES (?, 'listing', ?, ?, ?, 'listing', 'ListingDetail')
          `;
          db.query(insertSql, [follower.buyer_id, title, body, id], (err) => {
            if (err) console.warn('Failed to save notification to inbox:', err);
            resolve();
          });
        });
      }
    }

    // Send to topic (all followers subscribed)
    const messaging = admin.messaging();
    if (typeof messaging.sendToTopic === 'function') {
      await messaging.sendToTopic(topic, payload);
    } else {
      await messaging.send({ topic, notification: payload.notification, data: payload.data });
    }
    console.log(`📣 Sent listing notification to topic ${topic}`);

    // Also send to individual tokens as fallback (fetch tokens of followers)
    if (followers && followers.length) {
      const buyerIds = followers.map(f => f.buyer_id);
      const tokensRows = await new Promise((resolve, reject) => {
        const q = `SELECT DISTINCT fcm_token FROM fcm_tokens WHERE user_id IN (${buyerIds.join(',')})`;
        db.query(q, (err, rows) => err ? reject(err) : resolve(rows));
      }).catch(() => []);

      const tokens = (tokensRows || []).map(r => r.fcm_token).filter(Boolean);
      if (tokens.length) {
        // Batch send to tokens (limit 500 per call)
        const BATCH = 400;
        const messaging = admin.messaging();
        for (let i = 0; i < tokens.length; i += BATCH) {
          const batch = tokens.slice(i, i + BATCH);
          if (typeof messaging.sendMulticast === 'function') {
            const message = { tokens: batch, notification: payload.notification, data: payload.data };
            const response = await messaging.sendMulticast(message);
            console.log(`📩 Multicast sent: ${response.successCount} successful, ${response.failureCount} failed`);
          } else if (typeof messaging.sendAll === 'function') {
            const messages = batch.map(t => ({ token: t, notification: payload.notification, data: payload.data }));
            const response = await messaging.sendAll(messages);
            console.log(`📩 sendAll: ${response.successCount} successful, ${response.failureCount} failed`);
          } else {
            // Fallback: send individually
            const results = await Promise.allSettled(batch.map(t => messaging.send({ token: t, notification: payload.notification, data: payload.data })));
            const successCount = results.filter(r => r.status === 'fulfilled').length;
            const failureCount = results.length - successCount;
            console.log(`📩 Individual sends: ${successCount} successful, ${failureCount} failed`);
            if (failureCount > 0) {
              const failures = results
                .map((r, idx) => ({ r, token: batch[idx] }))
                .filter(x => x.r.status === 'rejected')
                .slice(0, 5)
                .map(x => ({ token: x.token, reason: x.r.reason && x.r.reason.message ? x.r.reason.message : String(x.r.reason) }));
              console.warn('Some token send failures (up to 5):', failures);
            }
          }
        }
      }
    }
  } catch (err) {
    console.error('Error sending listing notification:', err);
  }
}

async function subscribeUserToTopic(db, userId, topic) {
  if (!initialized) return console.warn('FCM not initialized; skipping subscribeUserToTopic');
  try {
    const tokensRows = await new Promise((resolve, reject) => {
      db.query('SELECT DISTINCT fcm_token FROM fcm_tokens WHERE user_id = ?', [userId], (err, rows) => err ? reject(err) : resolve(rows));
    });
    const tokens = (tokensRows || []).map(r => r.fcm_token).filter(Boolean);
    if (tokens.length === 0) return;
    const res = await admin.messaging().subscribeToTopic(tokens, topic);
    console.log(`🔔 Subscribed ${tokens.length} tokens for user ${userId} to topic ${topic}`);
    return res;
  } catch (err) {
    console.error('subscribeUserToTopic error:', err);
  }
}

async function unsubscribeUserFromTopic(db, userId, topic) {
  if (!initialized) return console.warn('FCM not initialized; skipping unsubscribeUserFromTopic');
  try {
    const tokensRows = await new Promise((resolve, reject) => {
      db.query('SELECT DISTINCT fcm_token FROM fcm_tokens WHERE user_id = ?', [userId], (err, rows) => err ? reject(err) : resolve(rows));
    });
    const tokens = (tokensRows || []).map(r => r.fcm_token).filter(Boolean);
    if (tokens.length === 0) return;
    const res = await admin.messaging().unsubscribeFromTopic(tokens, topic);
    console.log(`🔕 Unsubscribed ${tokens.length} tokens for user ${userId} from topic ${topic}`);
    return res;
  } catch (err) {
    console.error('unsubscribeUserFromTopic error:', err);
  }
}

module.exports = {
  init,
  sendListingNotification,
  subscribeUserToTopic,
  unsubscribeUserFromTopic,
  sendBatch,
  admin, // export for advanced usage
};

/**
 * Send notification to multiple tokens at once
 */
async function sendBatch(tokens, payload) {
  if (!initialized || !admin) {
    console.warn('FCM not initialized; skipping sendBatch');
    return 0;
  }

  if (!tokens || tokens.length === 0) return 0;

  try {
    const messaging = admin.messaging();
    const BATCH_SIZE = 400;
    let totalSuccess = 0;

    for (let i = 0; i < tokens.length; i += BATCH_SIZE) {
      const batch = tokens.slice(i, i + BATCH_SIZE).filter(Boolean);
      if (batch.length === 0) continue;

      try {
        let response;
        if (typeof messaging.sendMulticast === 'function') {
          // Use sendMulticast if available (faster)
          response = await messaging.sendMulticast({
            tokens: batch,
            notification: payload.notification,
            data: payload.data,
          });
          totalSuccess += response.successCount;
          console.log(`📬 Batch ${i / BATCH_SIZE + 1}: ${response.successCount}/${batch.length} sent`);
        } else {
          // Fallback to individual sends
          const messages = batch.map(t => ({
            token: t,
            notification: payload.notification,
            data: payload.data,
          }));
          const results = await messaging.sendAll(messages);
          totalSuccess += results.successCount;
          console.log(`📬 Batch ${i / BATCH_SIZE + 1}: ${results.successCount}/${batch.length} sent`);
        }
      } catch (err) {
        console.warn(`Batch error (tokens ${i}-${i + BATCH_SIZE}):`, err.message);
      }
    }

    return totalSuccess;
  } catch (err) {
    console.error('sendBatch error:', err);
    return 0;
  }
}
