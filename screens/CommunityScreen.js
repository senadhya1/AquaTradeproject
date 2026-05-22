import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Image,
  SafeAreaView,
  StatusBar,
  ActivityIndicator,
  RefreshControl,
  FlatList,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Colors } from '../theme/colors';
import communityService from '../services/communityService';
import NotificationsScreen from './NotificationsScreen';
import { getConversations } from '../services/chatService';
import socket from '../services/socket';
import API_CONFIG from '../config';

const API_URL = API_CONFIG.BASE_URL;

const CommunityScreen = ({ route, navigation }) => {
  // Try to get user from route params, or use a fallback
  const user = route?.params?.user || route?.params?.currentUser;

  // If no user from params, try to get from parent route
  const parentRoute = route?.params?.parentRoute;
  const finalUser = user || parentRoute?.params?.user;
  const finalBuyerId = finalUser?.id;
  const buyerId = finalBuyerId; // effective id used throughout

  const [activeTab, setActiveTab] = useState('notifications');
  const [discoverTab, setDiscoverTab] = useState('all');
  const [fishermen, setFishermen] = useState([]);
  const [loadingFishermen, setLoadingFishermen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  
  // Notifications state
  const [notifications, setNotifications] = useState([]);
  const [loadingNotifications, setLoadingNotifications] = useState(false);
  const [notificationFilter, setNotificationFilter] = useState('All');
  const [refreshing, setRefreshing] = useState(false);

  // Chats state
  const [conversations, setConversations] = useState([]);
  const [loadingConversations, setLoadingConversations] = useState(false);

  // Real-time polling
  const notificationPollInterval = useRef(null);
  const POLL_INTERVAL = 5000; // Poll every 5 seconds for new notifications

  // Initial load
  useEffect(() => {
    if (!finalBuyerId) {
      console.warn('No user ID available for Community screen');
      return;
    }
    loadInitialData();
  }, [buyerId]);

  // Real-time notification polling
  useEffect(() => {
    if (!buyerId || activeTab !== 'notifications') return;

    // Start polling
    notificationPollInterval.current = setInterval(() => {
      fetchNotifications();
    }, POLL_INTERVAL);

    // Cleanup
    return () => {
      if (notificationPollInterval.current) {
        clearInterval(notificationPollInterval.current);
      }
    };
  }, [buyerId, activeTab]);

  // Load conversations when chats tab is active
  useEffect(() => {
    if (activeTab === 'chats' && finalBuyerId) {
      fetchConversations();
    }
  }, [activeTab, buyerId]);

  // Listen for real-time conversation updates
  useEffect(() => {
    if (activeTab !== 'chats' || !buyerId) return;

    const handleConversationUpdated = () => {
      // Refresh conversations when a new message is sent/received
      fetchConversations();
    };

    socket.on('conversation_updated', handleConversationUpdated);

    return () => {
      socket.off('conversation_updated', handleConversationUpdated);
    };
  }, [activeTab, buyerId]);

  const loadInitialData = async () => {
    if (!finalUser) return;
    if (finalUser.role === 'buyer') {
      await Promise.all([fetchFishermen(), fetchNotifications()]);
    } else {
      // fisherman: fetch buyers and fisherman notifications
      console.log('CommunityScreen: detected fisherman, loading buyers, userId=', finalBuyerId);
      await Promise.all([fetchBuyers(), fetchNotificationsForFisherman()]);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadInitialData();
    if (activeTab === 'chats') {
      await fetchConversations();
    }
    setRefreshing(false);
  };

  // Fetch conversations
  const fetchConversations = async () => {
    if (!finalBuyerId) return;

    setLoadingConversations(true);
    try {
      const res = await getConversations(finalBuyerId);
      if (res.success && res.conversations) {
        const convs = res.conversations;

        // Enrich each conversation with a display_avatar (full URL)
        const enriched = await Promise.all(convs.map(async (c) => {
          const otherUserId = String(c.user_a) === String(buyerId) ? c.user_b : c.user_a;

          // avatar columns may be present as user_a_avatar / user_b_avatar
          const rawAvatar = String(c.user_a) === String(buyerId) ? c.user_b_avatar : c.user_a_avatar;

          let display_avatar = null;
          if (rawAvatar) {
            display_avatar = rawAvatar;
            if (!display_avatar.startsWith('http')) {
              if (!display_avatar.startsWith('/')) display_avatar = `/${display_avatar}`;
              display_avatar = `${API_URL}${display_avatar}`;
            }
          } else {
            // Fallback: fetch user record
            try {
              const r = await fetch(`${API_URL}/api/user/${otherUserId}`);
              const d = await r.json();
              if (d && d.user && d.user.avatar) {
                display_avatar = d.user.avatar.startsWith('http') ? d.user.avatar : `${API_URL}${d.user.avatar}`;
              }
            } catch (e) {
              // ignore
            }
          }

          return { ...c, display_avatar };
        }));

        setConversations(enriched);
      }
    } catch (error) {
      console.error('Fetch conversations error:', error);
    } finally {
      setLoadingConversations(false);
    }
  };

  // Fetch buyers (for fishermen discover)
  const fetchBuyers = async () => {
    if (!finalBuyerId) return;
    console.log('fetchBuyers: calling API for fishermanId=', finalBuyerId, 'search=', searchQuery);
    setLoadingFishermen(true);
    try {
      const result = await communityService.getBuyers(finalBuyerId, searchQuery);
      console.log('fetchBuyers result:', result && result.buyers ? result.buyers.length : 'no-result', result);
      if (result.success) {
        const transformed = result.buyers.map((b, idx) => ({
          id: b.id,
          name: b.name,
          initials: b.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0,2),
          location: b.location || 'Unknown',
          tags: ['Buyer'],
          certified: false,
          following: false,
          color: '#90CAF9',
          avatar: b.avatar,
        }));
        setFishermen(transformed);
      }
    } catch (error) {
      console.warn('Failed to fetch buyers:', error);
    } finally {
      setLoadingFishermen(false);
    }
  };

  // Ensure buyers are loaded when fisherman visits Discover tab or when search changes
  useEffect(() => {
    if (finalUser && finalUser.role === 'fisherman' && activeTab === 'discover') {
      fetchBuyers();
    }
  }, [finalUser?.id, activeTab, searchQuery]);

  const fetchNotificationsForFisherman = async () => {
    if (!finalBuyerId) return;
    setLoadingNotifications(true);
    try {
      const result = await communityService.getNotificationsForFisherman(finalBuyerId);
      if (result.success) setNotifications(result.notifications || []);
    } catch (err) { console.warn('Failed to fetch fisherman notifications', err); }
    finally { setLoadingNotifications(false); }
  };

  // Fetch fishermen from real database
  const fetchFishermen = async () => {
    if (!buyerId) return;
    setLoadingFishermen(true);
    try {
      const result = await communityService.getFishermen(buyerId, searchQuery);
      if (result.success) {
        const transformedFishermen = result.fishermen.map((f, idx) => {
          const colors_list = ['#1976D2', '#2196F3', '#42A5F5', '#64B5F6', '#90CAF9'];
          
          let tags = ['Fish'];
          if (f.specialties) {
            if (typeof f.specialties === 'string') {
              tags = f.specialties.split(',').map(t => t.trim()).slice(0, 3);
            } else if (Array.isArray(f.specialties)) {
              tags = f.specialties.slice(0, 3);
            }
          }
          
          return {
            id: f.id,
            name: f.name,
            initials: f.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2),
            location: f.location || 'Unknown Location',
            harbor: 'Fishing Harbour',
            rating: parseFloat(f.rating) || 4.5,
            sales: f.sales || 0,
            tags: tags,
            certified: f.certified,
            following: f.isFollowing || false,
            color: colors_list[idx % colors_list.length],
            avatar: f.avatar,
          };
        });
        setFishermen(transformedFishermen);
      }
    } catch (error) {
      console.warn('Failed to fetch fishermen:', error);
    } finally {
      setLoadingFishermen(false);
    }
  };

  // Fetch notifications with real-time updates
  const fetchNotifications = async () => {
    if (!finalBuyerId) return;
    try {
      if (finalUser && finalUser.role === 'buyer') {
        const result = await communityService.getNotifications(finalBuyerId);
        if (result.success) setNotifications(result.notifications || []);
      } else {
        const result = await communityService.getNotificationsForFisherman(finalBuyerId);
        if (result.success) setNotifications(result.notifications || []);
      }
    } catch (error) {
      console.warn('Failed to fetch notifications:', error);
    }
  };

  // Handle follow button press
  const handleFollowPress = async (fishermanId, isCurrentlyFollowing) => {
    if (!buyerId) {
      alert('User not authenticated');
      return;
    }

    try {
      if (finalUser && finalUser.role === 'buyer') {
        if (isCurrentlyFollowing) {
          await communityService.unfollowFisherman(buyerId, fishermanId);
        } else {
          await communityService.followFisherman(buyerId, fishermanId);
        }
      } else if (finalUser && finalUser.role === 'fisherman') {
        // Fisherman following a buyer
        const fishermanIdLocal = buyerId; // when role is fisherman, buyerId holds current user's id
        if (isCurrentlyFollowing) {
          await communityService.unfollowBuyer(fishermanIdLocal, fishermanId);
        } else {
          await communityService.followBuyer(fishermanIdLocal, fishermanId);
        }
      }

      // Update local state for UI
      setFishermen(prev =>
        prev.map(f => (f.id === fishermanId ? { ...f, following: !isCurrentlyFollowing } : f))
      );
    } catch (error) {
      console.error('Follow/unfollow error:', error);
      alert('Failed to update follow status');
    }
  };

  // Filter fishermen based on search and tab
  const getFilteredFishermen = () => {
    let filtered = fishermen.filter(f =>
      f.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      f.location.toLowerCase().includes(searchQuery.toLowerCase()) ||
      f.tags.some(tag => tag.toLowerCase().includes(searchQuery.toLowerCase()))
    );

    if (discoverTab === 'following') {
      filtered = filtered.filter(f => f.following);
    }

    return filtered;
  };

  // Filter notifications
  const getFilteredNotifications = () => {
    if (notificationFilter === 'All') return notifications;
    
    const filterMap = {
      'New catch': 'new_catch',
      'Price update': 'price_update',
      'Orders': 'order_confirmed',
    };
    
    return notifications.filter(n => n.notification_type === filterMap[notificationFilter]);
  };

  // Transform real notifications for display
  const NotificationCard = ({ item }) => {
    const getNotificationIcon = (type) => {
      switch (type) {
        case 'new_catch':
          return 'fish';
        case 'auction_started':
          return 'lightning-bolt';
        case 'order_confirmed':
          return 'checkmark-circle';
        case 'price_update':
          return 'chart-box';
        default:
          return 'bell';
      }
    };

    const getNotificationColor = (type) => {
      switch (type) {
        case 'new_catch':
          return { bg: '#D4F1D4', tag: '#2196F3' };
        case 'auction_started':
          return { bg: '#FFE4B5', tag: '#FF9800' };
        case 'order_confirmed':
          return { bg: '#B3E5FC', tag: '#2196F3' };
        case 'price_update':
          return { bg: '#F3E5F5', tag: '#9C27B0' };
        default:
          return { bg: '#E8EAF6', tag: '#2196F3' };
      }
    };

    const colors_obj = getNotificationColor(item.notification_type);
    const timeAgo = getTimeAgo(item.timestamp);

    return (
      <View style={[styles.notificationCard, { borderLeftColor: colors_obj.tag, borderLeftWidth: 4 }]}>
        <View style={[styles.notificationIcon, { backgroundColor: colors_obj.bg }]}>
          {item.notification_type === 'new_catch' && <MaterialCommunityIcons name="fish" size={24} color={colors_obj.tag} />}
          {item.notification_type === 'auction_started' && <MaterialCommunityIcons name="lightning-bolt" size={24} color={colors_obj.tag} />}
          {item.notification_type === 'order_confirmed' && <Ionicons name="checkmark-circle" size={24} color={colors_obj.tag} />}
          {item.notification_type === 'price_update' && <MaterialCommunityIcons name="chart-box" size={24} color={colors_obj.tag} />}
        </View>
        
        <View style={styles.notificationContent}>
          <View style={styles.notificationHeader}>
            <Text style={styles.notificationTitle}>{item.title}</Text>
            <TouchableOpacity onPress={() => communityService.deleteNotification(item.id)}>
              <Ionicons name="close" size={20} color="#999" />
            </TouchableOpacity>
          </View>
          <Text style={styles.notificationDescription}>{item.description}</Text>
          <View style={styles.notificationFooter}>
            <Text style={styles.notificationAuthor}>{item.fisherman_name}</Text>
            <Text style={styles.notificationTime}>{timeAgo}</Text>
          </View>
        </View>

        <View style={[styles.notificationTag, { backgroundColor: colors_obj.tag }]}>
          <Text style={styles.notificationTagText}>{item.notification_type === 'new_catch' ? 'New catch' : item.notification_type.replace('_', ' ')}</Text>
        </View>
      </View>
    );
  };

  // Helper function to format time
  const getTimeAgo = (timestamp) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString();
  };

  const FishermanCard = ({ item }) => (
    <View style={styles.fishermanCard}>
      <View style={[styles.fishermanAvatar, { backgroundColor: item.color }]}>
        {item.avatar ? (
          <Image 
            source={{ uri: item.avatar }} 
            style={styles.fishermanAvatarImage}
          />
        ) : (
          <Text style={styles.fishermanInitials}>{item.initials}</Text>
        )}
      </View>
      
      <View style={styles.fishermanInfo}>
        <Text style={styles.fishermanName}>{item.name}</Text>
        <View style={styles.fishermanLocation}>
          <Ionicons name="location" size={14} color="#666" />
          <Text style={styles.fishermanLocationText}>{item.location}</Text>
        </View>
        <Text style={styles.fishermanHarbor}>{item.harbor}</Text>

        <View style={styles.fishermanTags}>
          {item.tags.map((tag, idx) => (
            <View key={idx} style={styles.tag}>
              <Text style={styles.tagText}>{tag}</Text>
            </View>
          ))}
        </View>

        <View style={styles.fishermanFooter}>
          {item.certified && (
            <View style={styles.certified}>
              <Ionicons name="checkmark" size={12} color="#2196F3" />
              <Text style={styles.certifiedText}>Certified</Text>
            </View>
          )}
        </View>
      </View>

      {finalUser && (finalUser.role === 'buyer' || finalUser.role === 'fisherman') && (
        <TouchableOpacity
          style={[
            styles.followButton,
            item.following && styles.followingButton,
          ]}
          onPress={() => handleFollowPress(item.id, item.following)}
        >
          <Text style={[
            styles.followButtonText,
            item.following && styles.followingButtonText,
          ]}>
            {item.following ? '✓ Following' : '+ Follow'}
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#fff" />
      
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Community</Text>
      </View>

      {/* Main Tabs */}
      <View style={styles.mainTabs}>
        <TouchableOpacity
          style={[styles.mainTab, activeTab === 'notifications' && styles.mainTabActive]}
          onPress={() => setActiveTab('notifications')}
        >
          <Ionicons name="notifications-outline" size={16} color={activeTab === 'notifications' ? '#fff' : '#666'} style={styles.tabIcon} />
          <Text style={[
            styles.mainTabText,
            activeTab === 'notifications' && styles.mainTabTextActive,
          ]}>
            Notifications
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.mainTab, activeTab === 'chats' && styles.mainTabActive]}
          onPress={() => setActiveTab('chats')}
        >
          <MaterialCommunityIcons name="chat" size={16} color={activeTab === 'chats' ? '#fff' : '#666'} style={styles.tabIcon} />
          <Text style={[
            styles.mainTabText,
            activeTab === 'chats' && styles.mainTabTextActive,
          ]}>
            Chats
          </Text>
        </TouchableOpacity>
        
        <TouchableOpacity
          style={[styles.mainTab, activeTab === 'discover' && styles.mainTabActive]}
          onPress={() => setActiveTab('discover')}
        >
          <Ionicons name="search" size={16} color={activeTab === 'discover' ? '#fff' : '#666'} style={styles.tabIcon} />
          <Text style={[
            styles.mainTabText,
            activeTab === 'discover' && styles.mainTabTextActive,
          ]}>
            {finalUser && finalUser.role === 'fisherman' ? 'Discover buyers' : 'Discover fishermen'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Content */}
      {activeTab === 'notifications' ? (
        <View style={styles.content}>
          <NotificationsScreen route={{ params: { user: finalUser } }} navigation={navigation} />
        </View>
      ) : (
        <ScrollView 
          style={styles.content} 
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        >
          {activeTab === 'chats' ? (
          <>
            {/* Chats List */}
            {loadingConversations ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color="#2196F3" />
                <Text style={styles.loadingText}>Loading chats...</Text>
              </View>
            ) : conversations.length > 0 ? (
              <View style={styles.chatsList}>
                {conversations.map((conversation) => {
                  const otherUserId = String(conversation.user_a) === String(buyerId)
                    ? conversation.user_b
                    : conversation.user_a;
                  const otherUserName = String(conversation.user_a) === String(buyerId)
                    ? conversation.user_b_name
                    : conversation.user_a_name;

                  // pick the avatar for the other user
                  const otherUserAvatar = conversation.display_avatar || `${API_URL}/uploads/default-avatar.png`;

                  // Build a lightweight listing preview if the last message contains an attachment/listing
                  const listingPreview = conversation.last_message_type === 'listing' || conversation.last_attachment_url
                    ? {
                        image_url: conversation.last_attachment_url || null,
                        title: conversation.last_message || null,
                      }
                    : null;

                  return (
                    <TouchableOpacity
                      key={conversation.id}
                      style={styles.conversationItem}
                      onPress={() => {
                        navigation.navigate('Chat', {
                          otherId: otherUserId,
                          otherName: otherUserName,
                          otherImage: otherUserAvatar,
                          listing: listingPreview,
                          currentUser: user,
                        });
                      }}
                    >
                      <Image
                        source={{ uri: otherUserAvatar }}
                        style={styles.chatAvatar}
                      />
                      <View style={styles.conversationInfo}>
                        <View style={styles.conversationHeader}>
                          <Text style={styles.conversationName}>{otherUserName}</Text>
                          <Text style={styles.conversationTime}>
                            {conversation.last_at
                              ? new Date(conversation.last_at).toLocaleTimeString('en-US', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })
                              : ''}
                          </Text>
                        </View>
                        <Text
                          style={styles.conversationMessage}
                          numberOfLines={1}
                        >
                          {conversation.last_message || 'No messages yet'}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : (
              <View style={styles.emptyContainer}>
                <MaterialCommunityIcons name="message-outline" size={48} color="#ccc" />
                <Text style={styles.emptyText}>No chats yet</Text>
                <Text style={styles.emptySubtext}>{finalUser && finalUser.role === 'fisherman' ? 'Start chatting with buyers from the Discover tab' : 'Start chatting with fishermen from the Discover tab'}</Text>
              </View>
            )}
          </>
        ) : (
          <>
            {/* Search Bar */}
            <View style={styles.searchContainer}>
              <Ionicons name="search" size={18} color="#999" />
              <TextInput
                style={styles.searchInput}
                placeholder="Name, harbour, fish type, boat..."
                placeholderTextColor="#999"
                value={searchQuery}
                onChangeText={setSearchQuery}
              />
            </View>

            {/* Discover Tabs */}
            <View style={styles.discoverTabs}>
              {['All', 'Nearby', 'Top rated', 'Following'].map((tab) => (
                <TouchableOpacity
                  key={tab}
                  style={[
                    styles.discoverTab,
                    discoverTab === tab.toLowerCase() && styles.discoverTabActive,
                  ]}
                  onPress={() => setDiscoverTab(tab.toLowerCase())}
                >
                  <Text style={[
                    styles.discoverTabText,
                    discoverTab === tab.toLowerCase() && styles.discoverTabTextActive,
                  ]}>
                    {tab}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* Follow Suggestion Card */}
            <View style={styles.followCard}>
              <View style={styles.followCardContent}>
                <Ionicons name="notifications" size={24} color="#fff" />
                <View style={styles.followCardText}>
                  <Text style={styles.followCardTitle}>Follow to get instant alerts</Text>
                  <Text style={styles.followCardDescription}>
                    Real-time notifications when they upload catches or change prices
                  </Text>
                </View>
              </View>
              <TouchableOpacity style={styles.followCardToggle}>
                <View style={styles.toggle} />
              </TouchableOpacity>
            </View>

            {/* Fishermen List */}
            {loadingFishermen ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color="#2196F3" />
                <Text style={styles.loadingText}>{finalUser && finalUser.role === 'fisherman' ? 'Loading buyers...' : 'Loading fishermen...'}</Text>
              </View>
            ) : (
              <View style={styles.fishermanList}>
                {getFilteredFishermen().length > 0 ? (
                  getFilteredFishermen().map((fisherman) => (
                    <FishermanCard key={fisherman.id} item={fisherman} />
                  ))
                ) : (
                  <View style={styles.emptyContainer}>
                    <MaterialCommunityIcons name="fish" size={48} color="#ccc" />
                    <Text style={styles.emptyText}>{finalUser && finalUser.role === 'fisherman' ? 'No buyers found' : 'No fishermen found'}</Text>
                    <Text style={styles.emptySubtext}>Try adjusting your search or filters</Text>
                  </View>
                )}
              </View>
            )}
          </>
        )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: '700',
    color: '#000',
  },
  headerIcons: {
    flexDirection: 'row',
    gap: 16,
  },
  headerIcon: {
    padding: 8,
  },
  mainTabs: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  titleIcon: {
    marginRight: 6,
  },
  mainTab: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 20,
    backgroundColor: '#f5f5f5',
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
  },
  mainTabActive: {
    backgroundColor: Colors.blueMid,
  },
  mainTabText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#666',
  },
  tabIcon: {
    marginRight: 8,
    marginLeft: 6,
  },
  mainTabTextActive: {
    color: '#fff',
  },
  content: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  
  // Notifications Styles
  notificationTabs: {
    flexDirection: 'row',
    marginBottom: 16,
    gap: 8,
  },
  notificationTab: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: '#f5f5f5',
  },
  notificationTabText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#666',
  },
  notificationTabTextActive: {
    color: Colors.blueMid,
  },
  notificationsList: {
    gap: 12,
    paddingBottom: 20,
  },
  notificationCard: {
    flexDirection: 'row',
    backgroundColor: '#f9f9f9',
    borderRadius: 12,
    padding: 12,
    alignItems: 'flex-start',
    gap: 12,
  },
  notificationIcon: {
    width: 50,
    height: 50,
    borderRadius: 25,
    justifyContent: 'center',
    alignItems: 'center',
  },
  notificationContent: {
    flex: 1,
  },
  notificationHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 4,
  },
  notificationTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#000',
    flex: 1,
  },
  notificationDescription: {
    fontSize: 12,
    color: '#666',
    marginBottom: 8,
    lineHeight: 18,
  },
  notificationFooter: {
    flexDirection: 'row',
    gap: 8,
  },
  notificationAuthor: {
    fontSize: 11,
    fontWeight: '600',
    color: '#333',
  },
  notificationTime: {
    fontSize: 11,
    color: '#999',
  },
  notificationTag: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    alignSelf: 'flex-start',
  },
  notificationTagText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#fff',
  },

  // Discover Styles
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f5f5f5',
    borderRadius: 12,
    paddingHorizontal: 12,
    marginBottom: 16,
    height: 40,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: '#000',
  },
  discoverTabs: {
    flexDirection: 'row',
    marginBottom: 16,
    gap: 8,
  },
  discoverTab: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: '#f5f5f5',
  },
  discoverTabActive: {
    backgroundColor: Colors.blueMid,
  },
  discoverTabText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#666',
  },
  discoverTabTextActive: {
    color: '#fff',
  },
  followCard: {
    flexDirection: 'row',
    backgroundColor: '#7C3AED',
    borderRadius: 16,
    padding: 14,
    marginBottom: 16,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  followCardContent: {
    flex: 1,
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
  },
  followCardText: {
    flex: 1,
  },
  followCardTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#fff',
    marginBottom: 4,
  },
  followCardDescription: {
    fontSize: 12,
    color: '#fff',
    lineHeight: 16,
  },
  followCardToggle: {
    width: 40,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.3)',
    justifyContent: 'center',
    alignItems: 'flex-end',
    paddingRight: 3,
  },
  toggle: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#fff',
  },
  fishermanList: {
    gap: 12,
    paddingBottom: 20,
  },
  fishermanCard: {
    flexDirection: 'row',
    backgroundColor: '#f9f9f9',
    borderRadius: 12,
    padding: 12,
    gap: 12,
    alignItems: 'flex-start',
  },
  fishermanAvatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    justifyContent: 'center',
    alignItems: 'center',
  },
  fishermanAvatarImage: {
    width: 50,
    height: 50,
    borderRadius: 25,
  },
  fishermanInitials: {
    fontSize: 18,
    fontWeight: '700',
    color: '#fff',
  },
  fishermanInfo: {
    flex: 1,
  },
  fishermanName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#000',
    marginBottom: 2,
  },
  fishermanLocation: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 2,
  },
  fishermanLocationText: {
    fontSize: 12,
    color: '#666',
  },
  fishermanHarbor: {
    fontSize: 11,
    color: '#999',
    marginBottom: 6,
  },
  fishermanTags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 6,
  },
  tag: {
    backgroundColor: '#e8f5e9',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  tagText: {
    fontSize: 11,
    color: Colors.blueMid,
    fontWeight: '600',
  },
  fishermanFooter: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  certified: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  certifiedText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#2196F3',
  },
  followButton: {
    borderWidth: 1.5,
    borderColor: Colors.blueMid,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    justifyContent: 'center',
  },
  followingButton: {
    backgroundColor: Colors.blueMid,
  },
  followButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.blueMid,
  },
  followingButtonText: {
    color: '#fff',
  },
  loadingContainer: {
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 40,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: '#666',
  },
  emptyContainer: {
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyText: {
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginTop: 16,
  },
  emptySubtext: {
    textAlign: 'center',
    fontSize: 13,
    color: '#999',
    marginTop: 8,
  },
  notificationTabActive: {
    backgroundColor: Colors.blueMid,
  },
  chatsList: {
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  conversationItem: {
    flexDirection: 'row',
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginVertical: 4,
    marginHorizontal: 4,
    backgroundColor: '#fff',
    borderRadius: 12,
    alignItems: 'center',
  },
  chatAvatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.bgCard,
    marginRight: 12,
  },
  conversationInfo: {
    flex: 1,
  },
  conversationHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  conversationName: {
    fontSize: 15,
    fontWeight: '600',
    color: Colors.textPrimary,
    flex: 1,
  },
  conversationTime: {
    fontSize: 12,
    color: '#999',
  },
  conversationMessage: {
    fontSize: 13,
    color: '#999',
  },
});

export default CommunityScreen;
