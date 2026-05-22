import React, { useEffect, useState, useRef } from 'react';
import {
  View,
  Text,
  SafeAreaView,
  TouchableOpacity,
  TextInput,
  FlatList,
  Image,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Alert,
  Dimensions,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Colors, FontFamily, Spacing, Radius } from '../theme/colors';
import socket, { connectSocket, disconnectSocket } from '../services/socket';
import { getMessages, markConversationRead } from '../services/chatService';
import API_CONFIG from '../config';

const API_URL = API_CONFIG.BASE_URL;
const { width } = Dimensions.get('window');

export default function ChatScreen({ route, navigation }) {
  const { otherId, otherName, otherImage, listing, currentUser } = route.params || {};
  const me = currentUser || null;
  const myId = me?.id;

  // Debug logging
  useEffect(() => {
    console.log('🔍 ChatScreen mounted - currentUser:', currentUser);
    console.log('🔍 ChatScreen - myId:', myId, 'otherId:', otherId);
  }, []);

  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [listingState, setListingState] = useState(listing || null);
  const [otherTyping, setOtherTyping] = useState(false);
  const [otherOnline, setOtherOnline] = useState(false);
  const [otherAvatar, setOtherAvatar] = useState(otherImage || null);
  const flatRef = useRef(null);
  const typingTimeoutRef = useRef(null);

  // Initialize and fetch messages
  useEffect(() => {
    if (!myId || !otherId) {
      Alert.alert('Error', 'Missing required user information');
      navigation.goBack();
      return;
    }

    // Setup header with back button
    navigation.setOptions({
      headerShown: false,
    });

    connectSocket(myId);
    
    // Fetch message history
    const loadMessages = async () => {
      try {
        const res = await getMessages(myId, otherId);
        if (res.success) {
          setMessages(res.messages || []);
          // If listing not provided via params, infer from messages
          if (!listingState || listingState === null) {
            const found = (res.messages || []).slice().reverse().find(m => m.message_type === 'listing' || m.attachment_url);
            if (found) {
              setListingState({
                image_url: found.attachment_url || null,
                title: found.message_text || null,
                unit_price: found.unit_price || null,
                quantity_kg: found.quantity_kg || null,
              });
            }
          }
          // Mark as read
          await markConversationRead(myId, otherId);
        }
      } catch (e) {
        console.warn('Failed to fetch messages:', e);
      } finally {
        setLoading(false);
      }
    };

    // Fetch other user's avatar if not provided
    const fetchOtherAvatar = async () => {
      if (!otherAvatar && otherId) {
        try {
          const res = await fetch(`${API_URL}/api/user/${otherId}`);
          const data = await res.json();
          if (data && data.success && data.user && data.user.avatar) {
            let avatar = data.user.avatar;
            if (!avatar.startsWith('http')) {
              if (!avatar.startsWith('/')) avatar = `/${avatar}`;
              avatar = `${API_URL}${avatar}`;
            }
            setOtherAvatar(avatar);
          }
        } catch (e) {
          console.warn('Failed to fetch other user avatar', e);
        }
      }
    };

    fetchOtherAvatar();
    loadMessages();

    // Socket event listeners
    const handleNewMessage = (msg) => {
      console.log('📬 [handleNewMessage] Received:', msg);
      if (String(msg.receiver_id) === String(myId) || String(msg.sender_id) === String(myId)) {
        if ((String(msg.sender_id) === String(myId) && String(msg.receiver_id) === String(otherId)) ||
            (String(msg.receiver_id) === String(myId) && String(msg.sender_id) === String(otherId))) {
          setMessages(prev => {
            // Avoid duplicates
            if (prev.some(m => m.message_id === msg.message_id)) {
              console.log('⚠️ Duplicate message, skipping');
              return prev;
            }
            console.log('✅ Adding new message to list');
            return [...prev, msg];
          });
        }
      }
    };

    const handleTyping = (data) => {
      if (String(data.from) === String(otherId)) {
        setOtherTyping(data.isTyping);
      }
    };

    const handleUserOnline = (data) => {
      if (String(data.userId) === String(otherId)) {
        setOtherOnline(true);
      }
    };

    const handleUserOffline = (data) => {
      if (String(data.userId) === String(otherId)) {
        setOtherOnline(false);
      }
    };

    socket.on('new_message', handleNewMessage);
    socket.on('typing', handleTyping);
    socket.on('user_online', handleUserOnline);
    socket.on('user_offline', handleUserOffline);

    // Listen for message_sent to confirm optimistic messages
    const handleMessageSent = (msg) => {
      console.log('✅ [handleMessageSent] Message confirmed:', msg);
      setMessages(prev => {
        return prev.map(m => {
          // Replace optimistic message (negative ID) with confirmed message
          if (m.message_id < 0 && String(m.sender_id) === String(msg.sender_id) && m.message_text === msg.message_text) {
            console.log('🔄 Replacing optimistic message with confirmed');
            return msg;
          }
          return m;
        });
      });
    };

    socket.on('message_sent', handleMessageSent);

    return () => {
      socket.off('new_message', handleNewMessage);
      socket.off('typing', handleTyping);
      socket.off('user_online', handleUserOnline);
      socket.off('user_offline', handleUserOffline);
      socket.off('message_sent', handleMessageSent);
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      disconnectSocket(myId);
    };
  }, [myId, otherId]);

  // Auto-scroll to bottom when messages change
  useEffect(() => {
    if (flatRef.current && messages.length > 0) {
      setTimeout(() => {
        flatRef.current?.scrollToEnd({ animated: true });
      }, 100);
    }
  }, [messages]);

  const handleSend = () => {
    if (!input.trim()) return;

    const msgData = {
      sender_id: myId,
      receiver_id: otherId,
      message_text: input.trim(),
      message_type: 'text',
    };
    console.log('📨 Sending message (optimistic + persist):', msgData);

    // Optimistic UI update
    const tempId = -(Date.now());
    const tempMsg = {
      message_id: tempId,
      conversation_id: null,
      sender_id: myId,
      receiver_id: otherId,
      message_text: input.trim(),
      message_type: 'text',
      status: 'sending',
      created_at: new Date().toISOString(),
    };

    setMessages(prev => [...prev, tempMsg]);
    setInput('');

    // Persist via REST as primary (ensures DB write). Also emit socket notification if connected.
    (async () => {
      try {
        const res = await fetch(`${API_URL}/api/messages`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(msgData),
        });

        const contentType = res.headers.get('content-type') || '';
        let data = null;

        if (contentType.includes('application/json')) {
          data = await res.json();
        } else {
          // Defensive: server returned non-JSON (likely an HTML error page)
          const text = await res.text();
          console.warn('📨 REST send returned non-JSON response:', res.status, text.substring(0, 500));
          // Mark as failed and bail out early
          setMessages(prev => prev.map(m => (m.message_id === tempId ? { ...m, status: 'failed' } : m)));
          return;
        }

        console.log('📨 REST send response:', data);
        if (data && data.success && data.message) {
          // Replace optimistic message with persisted message
          setMessages(prev => prev.map(m => (m.message_id === tempId ? data.message : m)));
        } else {
          // Mark as failed
          setMessages(prev => prev.map(m => (m.message_id === tempId ? { ...m, status: 'failed' } : m)));
        }
      } catch (e) {
        console.error('📨 REST send error:', e);
        setMessages(prev => prev.map(m => (m.message_id === tempId ? { ...m, status: 'failed' } : m)));
      }

      // Notify via socket so other clients receive a realtime update
      try {
        if (socket && socket.connected) {
          socket.emit('send_message', msgData, (ack) => {
            console.log('📨 socket ack:', ack);
          });
        }
      } catch (e) { console.warn('Socket emit failed', e); }
    })();
  };

  const handleTyping = (text) => {
    setInput(text);
    
    // Debounce typing indicator
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    
    socket.emit('typing', { from: myId, to: otherId, isTyping: text.length > 0 });
    
    typingTimeoutRef.current = setTimeout(() => {
      socket.emit('typing', { from: myId, to: otherId, isTyping: false });
    }, 3000);
  };

  const renderMessage = ({ item }) => {
    const isMe = String(item.sender_id) === String(myId);
    const time = new Date(item.created_at).toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });

    return (
      <View style={[styles.messageContainer, isMe ? styles.sentContainer : styles.receivedContainer]}>
        <View style={[styles.messageBubble, isMe ? styles.sentBubble : styles.receivedBubble]}>
          <Text style={[styles.messageText, isMe ? styles.sentText : styles.receivedText]}>
            {item.message_text}
          </Text>
          <Text style={[styles.timestamp, isMe ? styles.sentTimestamp : styles.receivedTimestamp]}>
            {time}
          </Text>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Text style={styles.backIcon}>←</Text>
        </TouchableOpacity>
        <Image
          source={otherAvatar ? { uri: otherAvatar } : { uri: `${API_URL}/uploads/default-avatar.png` }}
          style={styles.headerAvatar}
        />
        <View style={styles.headerInfo}>
          <Text style={styles.headerName}>{otherName || 'Seller'}</Text>
          <View style={styles.statusRow}>
            <View style={[styles.statusDot, otherOnline ? styles.onlineDot : styles.offlineDot]} />
            <Text style={styles.statusText}>{otherOnline ? 'Online' : 'Offline'}</Text>
          </View>
        </View>
        <TouchableOpacity style={styles.headerIcon}>
          <Text style={styles.headerIconText}>☎️</Text>
        </TouchableOpacity>
      </View>

      {/* Product Info Card */}
      {(listingState) && (
        <View style={styles.productCard}>
              <Image
                source={{ uri: (
                  listingState.image_url
                    ? (String(listingState.image_url).startsWith('http') ? listingState.image_url : `${API_URL}${listingState.image_url}`)
                    : (listingState.image ? (String(listingState.image).startsWith('http') ? listingState.image : listingState.image) : `${API_URL}/uploads/default-product.png`)
                ) }}
                style={styles.productImage}
              />
          <View style={styles.productInfo}>
                <Text style={styles.productName} numberOfLines={1}>
                  {listingState.fish_type || listingState.name || listingState.title || 'Product'}
            </Text>
                <Text style={styles.productPrice}>Rs {listingState.unit_price || listingState.price || 'N/A'}/kg</Text>
                <Text style={styles.productQuality}>{listingState.quantity_kg || listingState.quantity || 'N/A'} kg</Text>
          </View>
        </View>
      )}

      {/* Messages List */}
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.container}
      >
        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={Colors.blue} />
          </View>
        ) : messages.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyText}>Start a conversation</Text>
          </View>
        ) : (
          <FlatList
            ref={flatRef}
            data={messages}
            renderItem={renderMessage}
            keyExtractor={(item) => String(item.message_id)}
            contentContainerStyle={styles.messagesList}
            inverted={false}
          />
        )}

        {/* Typing Indicator */}
        {otherTyping && (
          <View style={styles.typingContainer}>
            <Text style={styles.typingText}>{otherName} is typing...</Text>
          </View>
        )}

        {/* Input Area */}
        <View style={styles.inputArea}>
          <TouchableOpacity style={styles.attachButton}>
            <Text style={styles.attachIcon}>📷</Text>
          </TouchableOpacity>
          <TextInput
            style={styles.input}
            placeholder="Type a message..."
            placeholderTextColor="#999"
            value={input}
            onChangeText={handleTyping}
            multiline
            maxHeight={80}
          />
          <TouchableOpacity
            style={[styles.sendButton, !input.trim() && styles.sendButtonDisabled]}
            onPress={handleSend}
            disabled={!input.trim()}
          >
            <Text style={styles.sendIcon}>✈️</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}


const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: Colors.white,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  backButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
  },
  backIcon: {
    fontSize: 24,
    color: Colors.blue,
  },
  headerAvatar: {
    width: 45,
    height: 45,
    borderRadius: 22.5,
    marginRight: 10,
    backgroundColor: Colors.bgCard,
  },
  headerInfo: {
    flex: 1,
  },
  headerName: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 4,
  },
  onlineDot: {
    backgroundColor: '#4CAF50',
  },
  offlineDot: {
    backgroundColor: '#999',
  },
  statusText: {
    fontSize: 12,
    color: '#666',
  },
  headerIcon: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerIconText: {
    fontSize: 20,
  },
  productCard: {
    flexDirection: 'row',
    padding: 12,
    backgroundColor: Colors.white,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  productImage: {
    width: 70,
    height: 70,
    borderRadius: 8,
    backgroundColor: Colors.bgCard,
  },
  productInfo: {
    flex: 1,
    marginLeft: 12,
    justifyContent: 'space-around',
  },
  productName: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  productPrice: {
    fontSize: 13,
    color: Colors.blue,
    fontWeight: '600',
  },
  productQuality: {
    fontSize: 12,
    color: '#999',
  },
  container: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 16,
    color: '#999',
  },
  messagesList: {
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 10,
  },
  messageContainer: {
    flexDirection: 'row',
    marginVertical: 6,
  },
  sentContainer: {
    justifyContent: 'flex-end',
  },
  receivedContainer: {
    justifyContent: 'flex-start',
  },
  messageBubble: {
    maxWidth: '75%',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 16,
  },
  sentBubble: {
    backgroundColor: Colors.blue,
    borderBottomRightRadius: 4,
  },
  receivedBubble: {
    backgroundColor: '#e0e0e0',
    borderBottomLeftRadius: 4,
  },
  messageText: {
    fontSize: 15,
    lineHeight: 20,
  },
  sentText: {
    color: '#fff',
  },
  receivedText: {
    color: Colors.textPrimary,
  },
  timestamp: {
    fontSize: 11,
    marginTop: 4,
  },
  sentTimestamp: {
    color: 'rgba(255,255,255,0.7)',
    textAlign: 'right',
  },
  receivedTimestamp: {
    color: '#999',
    textAlign: 'left',
  },
  typingContainer: {
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  typingText: {
    fontSize: 13,
    color: '#999',
    fontStyle: 'italic',
  },
  inputArea: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 8,
    paddingVertical: 8,
    backgroundColor: Colors.white,
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
  },
  attachButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  attachIcon: {
    fontSize: 20,
  },
  input: {
    flex: 1,
    backgroundColor: '#f0f0f0',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 15,
    marginHorizontal: 8,
    maxHeight: 80,
    color: Colors.textPrimary,
  },
  sendButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 20,
    backgroundColor: Colors.blue,
  },
  sendButtonDisabled: {
    opacity: 0.5,
  },
  sendIcon: {
    fontSize: 18,
  },
});
