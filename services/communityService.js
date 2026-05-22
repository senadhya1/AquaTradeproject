/**
 * Community Service - Handle all follow and notification operations
 * Works with real database and real-time notification polling
 */

import API_CONFIG from '../config';

const API_URL = API_CONFIG.BASE_URL;

// Safely parse a fetch Response as JSON when possible.
const safeParseJson = async (res) => {
  try {
    const ct = res.headers.get('content-type') || '';
    if (ct.includes('application/json')) {
      return await res.json();
    }
    // Not JSON — return text for debugging
    const text = await res.text();
    console.warn('Expected JSON response but received:', text.slice(0, 300));
    return null;
  } catch (err) {
    console.warn('safeParseJson error:', err);
    return null;
  }
};

export const communityService = {
  /**
   * Follow a fisherman
   */
  followFisherman: async (buyerId, fishermannId) => {
    try {
      const response = await fetch(
        `${API_URL}/api/buyer/${buyerId}/follow/${fishermannId}`,
        { method: 'POST' }
      );
      const data = await response.json();
      return { success: data.success, message: data.message };
    } catch (error) {
      console.error('Follow error:', error);
      return { success: false, error: error.message };
    }
  },

  /**
   * Unfollow a fisherman
   */
  unfollowFisherman: async (buyerId, fishermannId) => {
    try {
      const response = await fetch(
        `${API_URL}/api/buyer/${buyerId}/follow/${fishermannId}`,
        { method: 'DELETE' }
      );
      const data = await response.json();
      return { success: data.success, message: data.message };
    } catch (error) {
      console.error('Unfollow error:', error);
      return { success: false, error: error.message };
    }
  },

  /**
   * Get all fishermen with follow status
   */
  getFishermen: async (buyerId, search = '') => {
    try {
      let url = `${API_URL}/api/fishermen?buyer_id=${buyerId}`;
      if (search) {
        url += `&search=${encodeURIComponent(search)}`;
      }
      const response = await fetch(url);
      const data = await response.json();
      return {
        success: data.success,
        fishermen: data.fishermen || [],
      };
    } catch (error) {
      console.error('Get fishermen error:', error);
      return { success: false, fishermen: [], error: error.message };
    }
  },

  /**
   * Get list of buyers (for fishermen to discover)
   */
  getBuyers: async (fishermanId, search = '') => {
    try {
      let url = `${API_URL}/api/buyers`;
      if (fishermanId) url += `?fisherman_id=${encodeURIComponent(fishermanId)}`;
      if (search) url += `?search=${encodeURIComponent(search)}`;
      const response = await fetch(url);
      const data = await safeParseJson(response);
      if (!data) return { success: false, buyers: [], error: 'Non-JSON response from server' };
      return { success: data.success, buyers: data.buyers || [] };
    } catch (error) {
      console.error('Get buyers error:', error);
      return { success: false, buyers: [], error: error.message };
    }
  },

  /**
   * Follow a buyer (for fishermen)
   */
  followBuyer: async (fishermanId, buyerId) => {
    try {
      const response = await fetch(
        `${API_URL}/api/fisherman/${fishermanId}/follow/${buyerId}`,
        { method: 'POST' }
      );
      const data = await response.json();
      return { success: data.success, message: data.message };
    } catch (error) {
      console.error('Follow buyer error:', error);
      return { success: false, error: error.message };
    }
  },

  /**
   * Unfollow a buyer (for fishermen)
   */
  unfollowBuyer: async (fishermanId, buyerId) => {
    try {
      const response = await fetch(
        `${API_URL}/api/fisherman/${fishermanId}/follow/${buyerId}`,
        { method: 'DELETE' }
      );
      const data = await response.json();
      return { success: data.success, message: data.message };
    } catch (error) {
      console.error('Unfollow buyer error:', error);
      return { success: false, error: error.message };
    }
  },

  /**
   * Get followed buyers for a fisherman
   */
  getFollowingBuyers: async (fishermanId) => {
    try {
      const response = await fetch(`${API_URL}/api/fisherman/${fishermanId}/following`);
      const data = await response.json();
      return { success: data.success, following: data.following || [] };
    } catch (error) {
      console.error('Get following buyers error:', error);
      return { success: false, following: [], error: error.message };
    }
  },

  /**
   * Get notifications for a buyer
   * Polls database for real-time updates
   */
  getNotifications: async (buyerId, filter = 'all') => {
    try {
      let url = `${API_URL}/api/notifications/buyer/${buyerId}`;
      if (filter && filter !== 'all') {
        url += `?filter=${filter}`;
      }
      const response = await fetch(url);
      const data = await safeParseJson(response);
      if (!data) return { success: false, notifications: [], error: 'Non-JSON response from server' };
      return { success: data.success, notifications: data.notifications || [] };
    } catch (error) {
      console.error('Get notifications error:', error);
      return { success: false, notifications: [], error: error.message };
    }
  },

  /**
   * Get notifications for a fisherman
   */
  getNotificationsForFisherman: async (fishermanId) => {
    const url = `${API_URL}/api/notifications/fisherman/${fishermanId}`;
    try {
      console.log('[Notifications] Fetching from:', url);
      const response = await fetch(url, { 
        timeout: 10000,
        headers: { 'Accept': 'application/json' }
      });
      
      if (!response.ok) {
        console.warn(`[Notifications] HTTP ${response.status}: ${response.statusText}`);
        return { success: false, notifications: [], error: `HTTP ${response.status}` };
      }
      
      const data = await safeParseJson(response);
      if (!data) return { success: false, notifications: [], error: 'Non-JSON response from server' };
      console.log('[Notifications] Got', data.notifications?.length || 0, 'notifications');
      return { success: data.success, notifications: data.notifications || [] };
    } catch (error) {
      console.error('[Notifications] Network error:', error.message);
      console.error('[Notifications] URL attempted:', url);
      return { success: false, notifications: [], error: `Network error: ${error.message}` };
    }
  },

  /**
   * Mark notification as read
   */
  markNotificationAsRead: async (notificationId) => {
    try {
      const response = await fetch(
        `${API_URL}/api/notifications/${notificationId}/read`,
        { 
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' }
        }
      );
      const data = await response.json();
      return { success: data.success };
    } catch (error) {
      console.error('Mark read error:', error);
      return { success: false, error: error.message };
    }
  },

  /**
   * Delete notification
   */
  deleteNotification: async (notificationId) => {
    try {
      const response = await fetch(
        `${API_URL}/api/notifications/${notificationId}`,
        { method: 'DELETE' }
      );
      const data = await response.json();
      return { success: data.success };
    } catch (error) {
      console.error('Delete notification error:', error);
      return { success: false, error: error.message };
    }
  },

  /**
   * Get followed fishermen list
   */
  getFollowingFishermen: async (buyerId) => {
    try {
      const response = await fetch(`${API_URL}/api/buyer/${buyerId}/following`);
      const data = await response.json();
      return {
        success: data.success,
        following: data.following || [],
      };
    } catch (error) {
      console.error('Get following error:', error);
      return { success: false, following: [], error: error.message };
    }
  },
};

export default communityService;
