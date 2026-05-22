import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, RefreshControl } from 'react-native';
import communityService from '../services/communityService';

export default function NotificationsScreen({ route, navigation }) {
  const user = route?.params?.user || null;
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [error, setError] = useState(null);

  const fetchNotifications = async () => {
    if (!user || !user.id) return;
    setLoading(true);
    setError(null);
    try {
      const res = user.role === 'buyer'
        ? await communityService.getNotifications(user.id)
        : await communityService.getNotificationsForFisherman(user.id);
      
      if (res.success) {
        setNotifications(res.notifications || []);
        setError(null);
      } else {
        console.warn('[Notifications] API returned error:', res.error);
        setError(res.error || 'Failed to load notifications');
        setNotifications([]);
      }
    } catch (e) {
      console.error('[Notifications] Exception:', e.message);
      setError(`Error: ${e.message}`);
      setNotifications([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchNotifications(); }, [user?.id]);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchNotifications();
    setRefreshing(false);
  };

  const getNotificationBgColor = (type) => {
    switch(type) {
      case 'weather':
        return { backgroundColor: 'rgba(59, 130, 246, 0.08)', borderLeftColor: '#3b82f6', borderLeftWidth: 4 };
      case 'listing':
        return { backgroundColor: 'rgba(16, 185, 129, 0.08)', borderLeftColor: '#10b981', borderLeftWidth: 4 };
      default:
        return { backgroundColor: 'rgba(107, 114, 128, 0.05)', borderLeftColor: '#6b7280', borderLeftWidth: 4 };
    }
  };

  const handlePress = async (item) => {
    // Mark as read
    try {
      await communityService.markNotificationAsRead(item.id);
    } catch (e) { }

    // Navigate if payload contains listing id
    if (item.details && item.details.fish_type) {
      navigation.navigate('ListingDetail', { listingId: item.details.listingId || item.related_id });
    }
  };

  return (
    <View style={styles.container}>
      <FlatList
        data={notifications}
        keyExtractor={n => String(n.id)}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        renderItem={({ item }) => (
          <TouchableOpacity style={[styles.row, getNotificationBgColor(item.notification_type), item.read && styles.rowRead]} onPress={() => handlePress(item)}>
            <View style={styles.left}>
              <Text style={styles.title}>{item.title}</Text>
              <Text style={styles.sub}>{item.description}</Text>
            </View>
            <View style={styles.right}>
              <Text style={styles.time}>{new Date(item.timestamp).toLocaleString()}</Text>
            </View>
          </TouchableOpacity>
        )}
        ListEmptyComponent={() => (
          <View style={styles.empty}>
            {error ? (
              <>
                <Text style={styles.errorText}>⚠️  Connection Error</Text>
                <Text style={styles.errorDesc}>{error}</Text>
                <TouchableOpacity style={styles.retryBtn} onPress={fetchNotifications}>
                  <Text style={styles.retryText}>Retry</Text>
                </TouchableOpacity>
              </>
            ) : (
              <Text style={styles.emptyText}>No notifications</Text>
            )}
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f7fafc' },
  row: { flexDirection: 'row', padding: 14, marginHorizontal: 12, marginTop: 10, borderRadius: 10, alignItems: 'center', borderLeftWidth: 4 },
  rowRead: { opacity: 0.6 },
  left: { flex: 1 },
  right: { marginLeft: 8, alignItems: 'flex-end' },
  title: { fontSize: 14, fontWeight: '700', color: '#0d1b2a' },
  sub: { fontSize: 12, color: '#6b7f90', marginTop: 6 },
  time: { fontSize: 11, color: '#9aa8b4' },
  empty: { padding: 40, alignItems: 'center', justifyContent: 'center' },
  emptyText: { color: '#9aa8b4', fontSize: 16 },
  errorText: { color: '#dc2626', fontSize: 16, fontWeight: '600', marginBottom: 10 },
  errorDesc: { color: '#991b1b', fontSize: 13, textAlign: 'center', marginBottom: 16, maxWidth: '80%' },
  retryBtn: { backgroundColor: '#3b82f6', paddingVertical: 10, paddingHorizontal: 20, borderRadius: 8 },
  retryText: { color: '#fff', fontWeight: '600', fontSize: 14 },
});
