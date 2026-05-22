const notificationService = require('./notificationService');
const path = require('path');

async function sendDirect() {
  const serviceAccountPath = process.env.FIREBASE_SERVICE_ACCOUNT || path.join(__dirname, 'aquatrade-firebase-key.json');
  console.log('Using Firebase service account path:', serviceAccountPath);
  notificationService.init(serviceAccountPath);

  if (!notificationService.admin || !notificationService.admin.messaging) {
    console.error('Firebase Admin not available; aborting direct send');
    process.exit(1);
  }

  const payload = {
    notification: { title: 'Test Notification', body: 'This is a direct test to all_users topic' },
    data: { test: '1' },
  };

  try {
    const messaging = notificationService.admin.messaging();
    let sendPromise;
    if (typeof messaging.sendToTopic === 'function') {
      sendPromise = messaging.sendToTopic('all_users', payload);
    } else {
      // Use new send API
      const message = {
        topic: 'all_users',
        notification: payload.notification,
        data: payload.data,
      };
      sendPromise = messaging.send(message);
    }

    const res = await Promise.race([
      sendPromise,
      new Promise((_, rej) => setTimeout(() => rej(new Error('send timeout')), 20000)),
    ]);
    console.log('Direct send result:', res);
  } catch (e) {
    console.error('Direct send failed:', e);
  }
}

sendDirect().then(() => process.exit(0));
