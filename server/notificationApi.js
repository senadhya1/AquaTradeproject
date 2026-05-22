/**
 * AquaTrade Notification API Endpoints
 * 
 * Handles:
 * - FCM token registration
 * - Listing notifications
 * - Notification preferences
 * - Notification history
 */

module.exports = (app, db, notificationService) => {
  /**
   * POST /api/notifications/register-token
   * Register FCM token for a user
   */
  app.post('/api/notifications/register-token', (req, res) => {
    try {
      const { userId, fcmToken, deviceName, platform, userType } = req.body;

      if (!userId || !fcmToken) {
        return res.status(400).json({ success: false, error: 'Missing userId or fcmToken' });
      }

      // Check if token already exists
      db.query(
        'SELECT id FROM fcm_tokens WHERE fcm_token = ?',
        [fcmToken],
        (err, existing) => {
          if (err) {
            console.error('Token check error:', err);
            return res.status(500).json({ success: false, error: err.message });
          }

          if (existing && existing.length > 0) {
            // Update last used
            db.query(
              'UPDATE fcm_tokens SET user_id = ?, last_used_at = NOW(), is_active = TRUE WHERE fcm_token = ?',
              [userId, fcmToken],
              (err) => {
                if (err) {
                  console.error('Token update error:', err);
                  return res.status(500).json({ success: false, error: err.message });
                }
                res.json({ success: true, message: 'Token updated' });
              }
            );
          } else {
            // Insert new token
            db.query(
              'INSERT INTO fcm_tokens (user_id, fcm_token, device_name, platform, user_type) VALUES (?, ?, ?, ?, ?)',
              [userId, fcmToken, deviceName || 'Mobile Device', platform || 'Unknown', userType || 'buyer'],
              (err) => {
                if (err) {
                  console.error('Token insert error:', err);
                  return res.status(500).json({ success: false, error: err.message });
                }
                res.json({ success: true, message: 'Token registered' });
              }
            );
          }
        }
      );
    } catch (err) {
      console.error('Register token error:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  });

  /**
   * POST /api/notifications/unregister-token
   * Unregister FCM token
   */
  app.post('/api/notifications/unregister-token', (req, res) => {
    try {
      const { fcmToken } = req.body;

      if (!fcmToken) {
        return res.status(400).json({ success: false, error: 'Missing fcmToken' });
      }

      db.query(
        'DELETE FROM fcm_tokens WHERE fcm_token = ?',
        [fcmToken],
        (err) => {
          if (err) {
            console.error('Token delete error:', err);
            return res.status(500).json({ success: false, error: err.message });
          }
          res.json({ success: true, message: 'Token unregistered' });
        }
      );
    } catch (err) {
      console.error('Unregister token error:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  });

  /**
   * GET /api/notifications/history/:userId
   * Get notification history for user
   */
  app.get('/api/notifications/history/:userId', (req, res) => {
    try {
      const { userId } = req.params;
      const limit = parseInt(req.query.limit) || 20;
      const offset = parseInt(req.query.offset) || 0;

      db.query(
        'SELECT * FROM user_notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT ? OFFSET ?',
        [userId, limit, offset],
        (err, notifications) => {
          if (err) {
            console.error('Get history error:', err);
            return res.status(500).json({ success: false, error: err.message });
          }

          // Get total count
          db.query(
            'SELECT COUNT(*) as total FROM user_notifications WHERE user_id = ?',
            [userId],
            (err, countResult) => {
              if (err) {
                console.error('Count error:', err);
                return res.status(500).json({ success: false, error: err.message });
              }

              const total = countResult[0].total;
              const unreadCount = (notifications || []).filter(n => !n.is_read).length;

              res.json({
                success: true,
                notifications: notifications || [],
                total,
                unread: unreadCount,
              });
            }
          );
        }
      );
    } catch (err) {
      console.error('Get history error:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  });

  /**
   * POST /api/notifications/mark-read/:notificationId
   * Mark notification as read
   */
  app.post('/api/notifications/mark-read/:notificationId', (req, res) => {
    try {
      const { notificationId } = req.params;

      db.query(
        'UPDATE user_notifications SET is_read = TRUE, read_at = NOW() WHERE id = ?',
        [notificationId],
        (err) => {
          if (err) {
            console.error('Mark read error:', err);
            return res.status(500).json({ success: false, error: err.message });
          }
          res.json({ success: true, message: 'Marked as read' });
        }
      );
    } catch (err) {
      console.error('Mark read error:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  });

  /**
   * GET /api/notifications/preferences/:userId
   * Get notification preferences
   */
  app.get('/api/notifications/preferences/:userId', (req, res) => {
    try {
      const { userId } = req.params;

      db.query(
        'SELECT * FROM notification_preferences WHERE user_id = ?',
        [userId],
        (err, prefs) => {
          if (err) {
            console.error('Get prefs error:', err);
            return res.status(500).json({ success: false, error: err.message });
          }

          if (prefs && prefs.length > 0) {
            res.json({ success: true, preferences: prefs[0] });
          } else {
            // Create default preferences
            db.query(
              'INSERT INTO notification_preferences (user_id) VALUES (?)',
              [userId],
              (err) => {
                if (err) {
                  console.error('Insert prefs error:', err);
                  return res.status(500).json({ success: false, error: err.message });
                }

                // Fetch the newly created preferences
                db.query(
                  'SELECT * FROM notification_preferences WHERE user_id = ?',
                  [userId],
                  (err, newPrefs) => {
                    if (err) {
                      console.error('Fetch prefs error:', err);
                      return res.status(500).json({ success: false, error: err.message });
                    }
                    res.json({ success: true, preferences: newPrefs[0] });
                  }
                );
              }
            );
          }
        }
      );
    } catch (err) {
      console.error('Get preferences error:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  });

  /**
   * PUT /api/notifications/preferences/:userId
   * Update notification preferences
   */
  app.put('/api/notifications/preferences/:userId', (req, res) => {
    try {
      const { userId } = req.params;
      const { listing_notifications, weather_notifications, order_notifications, quiet_hours_enabled, quiet_start_time, quiet_end_time } = req.body;

      db.query(
        'UPDATE notification_preferences SET listing_notifications = ?, weather_notifications = ?, order_notifications = ?, quiet_hours_enabled = ?, quiet_start_time = ?, quiet_end_time = ? WHERE user_id = ?',
        [listing_notifications || 1, weather_notifications || 1, order_notifications || 1, quiet_hours_enabled || 0, quiet_start_time || '22:00', quiet_end_time || '06:00', userId],
        (err) => {
          if (err) {
            console.error('Update prefs error:', err);
            return res.status(500).json({ success: false, error: err.message });
          }
          res.json({ success: true, message: 'Preferences updated' });
        }
      );
    } catch (err) {
      console.error('Update preferences error:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  });

  /**
   * POST /api/notifications/follow/:buyerId/:fishermanId
   * Subscribe to fisherman notifications
   */
  app.post('/api/notifications/follow/:buyerId/:fishermanId', (req, res) => {
    try {
      const { buyerId, fishermanId } = req.params;

      db.query(
        'INSERT IGNORE INTO buyer_follows_fisherman (buyer_id, fisherman_id) VALUES (?, ?)',
        [buyerId, fishermanId],
        (err) => {
          if (err) {
            console.error('Follow error:', err);
            return res.status(500).json({ success: false, error: err.message });
          }

          // Subscribe to fisherman topic
          const topic = `fisherman_${fishermanId}_followers`;
          if (notificationService && notificationService.subscribeUserToTopic) {
            notificationService.subscribeUserToTopic(db, buyerId, topic);
          }

          res.json({ success: true, message: 'Following fisherman' });
        }
      );
    } catch (err) {
      console.error('Follow error:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  });

  /**
   * POST /api/notifications/unfollow/:buyerId/:fishermanId
   * Unsubscribe from fisherman notifications
   */
  app.post('/api/notifications/unfollow/:buyerId/:fishermanId', (req, res) => {
    try {
      const { buyerId, fishermanId } = req.params;

      db.query(
        'DELETE FROM buyer_follows_fisherman WHERE buyer_id = ? AND fisherman_id = ?',
        [buyerId, fishermanId],
        (err) => {
          if (err) {
            console.error('Unfollow error:', err);
            return res.status(500).json({ success: false, error: err.message });
          }

          // Unsubscribe from fisherman topic
          const topic = `fisherman_${fishermanId}_followers`;
          if (notificationService && notificationService.unsubscribeUserFromTopic) {
            notificationService.unsubscribeUserFromTopic(db, buyerId, topic);
          }

          res.json({ success: true, message: 'Unfollowed fisherman' });
        }
      );
    } catch (err) {
      console.error('Unfollow error:', err);
      res.status(500).json({ success: false, error: err.message });
    }
  });
};

console.log('✅ Notification API endpoints registered');
