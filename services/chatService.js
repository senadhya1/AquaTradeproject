import API_CONFIG from '../config';

const API_URL = API_CONFIG.BASE_URL;

export async function getConversations(userId) {
  try {
    const res = await fetch(`${API_URL}/api/conversations/${userId}`);
    return await res.json();
  } catch (e) {
    console.error('Get conversations error:', e);
    return { success: false, conversations: [] };
  }
}

export async function getMessages(userId, otherId) {
  try {
    const res = await fetch(`${API_URL}/api/messages/${userId}/${otherId}`);
    const data = await res.json();
    return data;
  } catch (e) {
    console.error('Get messages error:', e);
    return { success: false, messages: [] };
  }
}

export async function markConversationRead(userId, otherId) {
  try {
    await fetch(`${API_URL}/api/conversations/${userId}/${otherId}/read`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (e) {
    console.error('Mark read error:', e);
  }
}

export default {
  getConversations,
  getMessages,
  markConversationRead,
};
