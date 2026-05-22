import React, { useEffect, useState, useFocusEffect, useCallback } from 'react';
import {
  View,
  Text,
  SafeAreaView,
  FlatList,
  TouchableOpacity,
  Image,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  Alert,
} from 'react-native';
import { Colors, FontFamily } from '../theme/colors';
import { getConversations } from '../services/chatService';
import socket from '../services/socket';
import API_CONFIG from '../config';

const API_URL = API_CONFIG.BASE_URL;

export default function ConversationsScreen({ navigation, currentUser }) {
  const userId = currentUser?.id;
  const [conversations, setConversations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadConversations = useCallback(async () => {
    if (!userId) return;
    
    try {
      const res = await getConversations(userId);
      if (res.success && res.conversations) {
        setConversations(res.conversations);
      }
    } catch (e) {
      console.error('Load conversations error:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [userId]);

  // Load when screen is focused
  useFocusEffect(
    useCallback(() => {
      loadConversations();
    }, [loadConversations])
  );

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadConversations();
  }, [loadConversations]);

  const handleChatPress = (conversation) => {
    const otherUserId = String(conversation.user_a) === String(userId) ? conversation.user_b : conversation.user_a;
    const otherUserName = String(conversation.user_a) === String(userId) 
      ? conversation.user_b_name 
      : conversation.user_a_name;
    
    navigation.navigate('Chat', {
      otherId: otherUserId,
      otherName: otherUserName,
      otherImage: null,
      listing: null,
      currentUser: currentUser,
    });
  };

  const renderConversation = ({ item }) => {
    const otherUserId = String(item.user_a) === String(userId) ? item.user_b : item.user_a;
    const otherUserName = String(item.user_a) === String(userId) 
      ? item.user_b_name 
      : item.user_a_name;
    const lastMessage = item.last_message || 'No messages yet';
    const unreadCount = item.unread_count || 0;
    const lastMessageTime = item.last_at 
      ? new Date(item.last_at).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
      : '';

    return (
      <TouchableOpacity
        style={[styles.conversationItem, unreadCount > 0 && styles.unreadItem]}
        onPress={() => handleChatPress(item)}
      >
        <Image
          source={{ uri: `${API_URL}/uploads/default-avatar.png` }}
          style={styles.avatar}
        />
        <View style={styles.conversationInfo}>
          <View style={styles.conversationHeader}>
            <Text style={[styles.name, unreadCount > 0 && styles.unreadName]}>
              {otherUserName}
            </Text>
            <Text style={styles.time}>{lastMessageTime}</Text>
          </View>
          <Text
            style={[styles.lastMessage, unreadCount > 0 && styles.unreadMessage]}
            numberOfLines={1}
          >
            {lastMessage}
          </Text>
        </View>
        {unreadCount > 0 && (
          <View style={styles.unreadBadge}>
            <Text style={styles.unreadBadgeText}>{unreadCount}</Text>
          </View>
        )}
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Messages</Text>
      </View>

      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={Colors.blue} />
        </View>
      ) : conversations.length === 0 ? (
        <View style={styles.centerContainer}>
          <Text style={styles.emptyText}>No conversations yet</Text>
          <Text style={styles.emptySubText}>Start chatting with fishermen</Text>
        </View>
      ) : (
        <FlatList
          data={conversations}
          renderItem={renderConversation}
          keyExtractor={(item) => String(item.id)}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
          }
          contentContainerStyle={styles.listContent}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: Colors.white,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#666',
  },
  emptySubText: {
    fontSize: 14,
    color: '#999',
    marginTop: 8,
  },
  listContent: {
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  conversationItem: {
    flexDirection: 'row',
    padding: 12,
    marginVertical: 4,
    marginHorizontal: 8,
    backgroundColor: Colors.white,
    borderRadius: 12,
    alignItems: 'center',
  },
  unreadItem: {
    backgroundColor: '#f0f7ff',
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.bgCard,
  },
  conversationInfo: {
    flex: 1,
    marginLeft: 12,
  },
  conversationHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  name: {
    fontSize: 15,
    fontWeight: '500',
    color: Colors.textPrimary,
  },
  unreadName: {
    fontWeight: '700',
  },
  time: {
    fontSize: 12,
    color: '#999',
  },
  lastMessage: {
    fontSize: 13,
    color: '#999',
  },
  unreadMessage: {
    color: Colors.textPrimary,
    fontWeight: '500',
  },
  unreadBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: Colors.blue,
    justifyContent: 'center',
    alignItems: 'center',
  },
  unreadBadgeText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '700',
  },
});
