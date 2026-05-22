import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
  StyleSheet,
  Linking,
  Animated,
  Image,
} from 'react-native';
import API_CONFIG from '../config';
import { Colors, FontFamily, Radius, Spacing } from '../theme/colors';
import { communityService } from '../services/communityService';

const API_URL = API_CONFIG.BASE_URL;

const SORT_OPTIONS = [
  { key: 'default', label: 'Default', icon: '⚙️' },
  { key: 'priceAsc', label: 'Price ↑', icon: '📈' },
  { key: 'priceDesc', label: 'Price ↓', icon: '📉' },
];

const FILTERS = [
  { key: 'all', label: 'All', icon: '📋' },
  { key: 'direct', label: 'Direct', icon: '🚚' },
  { key: 'nearby', label: 'Nearby', icon: '📍' },
  { key: 'certified', label: 'Certified', icon: '✓' },
];

const freshnessMap = {
  now: { label: '1h — Very fresh', color: Colors.green },
  in1h: { label: '1.5h — Fresh', color: Colors.blue },
  in2h: { label: '3h — Fresh', color: Colors.blue },
  tomorrow_am: { label: 'Tomorrow', color: Colors.textDim },
};

const qualityStyles = {
  A: { label: 'Grade A', bg: Colors.bgGreenLight, color: Colors.greenDark },
  B: { label: 'Grade B', bg: Colors.bgSecondary, color: Colors.textSecondary },
  C: { label: 'Grade C', bg: Colors.warningBg, color: Colors.warning },
};

function getFishEmoji(name) {
  const lower = name?.toLowerCase() || '';
  if (lower.includes('tuna')) return '🐟';
  if (lower.includes('prawn') || lower.includes('shrimp')) return '🦐';
  if (lower.includes('seer') || lower.includes('mackerel')) return '🐠';
  if (lower.includes('lobster')) return '🦞';
  if (lower.includes('crab')) return '🦀';
  return '🐟';
}

function calculateTimeRemaining(auctionEndTime) {
  if (!auctionEndTime) return null;
  const endTime = new Date(auctionEndTime);
  const now = new Date();
  const diffMs = endTime - now;
  if (diffMs < 0) return 'Ended';
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return '< 1 min';
  if (minutes < 60) return `${minutes} min left`;
  const hours = Math.floor(minutes / 60);
  return `${hours}h ${minutes % 60}m left`;
}

export default function MarketplaceScreen({ route, navigation }) {
  const user = route?.params?.user || {};
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [activeFilter, setActiveFilter] = useState('all');
  const [sortOption, setSortOption] = useState('default');
  const [followedFishermen, setFollowedFishermen] = useState({});

  useEffect(() => {
    fetchListings();
  }, []);

  const fetchListings = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/listings`);
      const data = await res.json();
      if (data.success) {
        setListings(data.listings || []);
        // Fetch follow status for each fisherman if user is a buyer
        if (user?.id && user?.role === 'buyer') {
          loadFollowStatus(data.listings || []);
        }
      } else {
        console.warn('Marketplace fetch failed:', data.message);
      }
    } catch (err) {
      console.error('Marketplace fetch error:', err);
      Alert.alert('Connection error', 'Unable to load marketplace. Check your backend.');
    } finally {
      setLoading(false);
    }
  };

  const loadFollowStatus = async (listingsData) => {
    const followStatus = {};
    for (const listing of listingsData) {
      const fishermannId = listing.fisherman_id;
      followStatus[fishermannId] = followedFishermen[fishermannId] || false;
    }
    setFollowedFishermen(followStatus);
  };

  const handleFollowPress = async (fishermanId, fishermanName) => {
    if (!user?.id) {
      Alert.alert('Login required', 'Please log in to follow fishermen.');
      return;
    }

    const isFollowing = followedFishermen[fishermanId];
    
    try {
      if (isFollowing) {
        const result = await communityService.unfollowFisherman(user.id, fishermanId);
        if (result.success) {
          setFollowedFishermen({ ...followedFishermen, [fishermanId]: false });
          Alert.alert('Unfollowed', `You unfollowed ${fishermanName}`);
        } else {
          Alert.alert('Error', result.error || 'Failed to unfollow');
        }
      } else {
        const result = await communityService.followFisherman(user.id, fishermanId);
        if (result.success) {
          setFollowedFishermen({ ...followedFishermen, [fishermanId]: true });
          Alert.alert('Following', `You are now following ${fishermanName}`);
        } else {
          Alert.alert('Error', result.error || 'Failed to follow');
        }
      }
    } catch (err) {
      console.error('Follow action error:', err);
      Alert.alert('Error', 'Could not complete follow action');
    }
  };

  const filteredListings = useMemo(() => {
    const filtered = listings.filter((item) => {
      if (activeFilter === 'direct') {
        if (!item.delivery_method) return false;
        return item.delivery_method === 'pickup' || item.delivery_method === 'delivery' || item.delivery_method === 'both';
      }
      if (activeFilter === 'nearby') {
        if (!user.zone || !item.fisherman_zone) return false;
        return item.fisherman_zone.toLowerCase().includes(user.zone.toLowerCase());
      }
      if (activeFilter === 'certified') {
        return item.quality_grade === 'A';
      }
      return true;
    }).filter((item) => {
      if (!search.trim()) return true;
      const query = search.trim().toLowerCase();
      return [
        item.fish_type,
        item.fisherman_name,
        item.fisherman_zone,
        item.pickup_location,
      ].some((value) => value && value.toLowerCase().includes(query));
    });

    return filtered.sort((a, b) => {
      if (sortOption === 'priceAsc') return parseFloat(a.unit_price) - parseFloat(b.unit_price);
      if (sortOption === 'priceDesc') return parseFloat(b.unit_price) - parseFloat(a.unit_price);
      return 0;
    });
  }, [listings, activeFilter, search, user.zone, sortOption]);

  const handleOrderPress = (listing) => {
    Alert.alert(
      'Order now',
      `Request ${listing.fish_type} from ${listing.fisherman_name} in ${listing.fisherman_zone}.`,
      [{ text: 'OK' }]
    );
  };

  const handleCallSeller = (phoneNumber) => {
    if (phoneNumber) {
      Linking.openURL(`tel:${phoneNumber}`);
    } else {
      Alert.alert('Contact info', 'Seller phone number not available');
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer} bounces={false}>
        <View style={styles.headerContainer}>
          <View style={styles.headerTop}>
            <View>
              <Text style={styles.title}>Marketplace</Text>
              <Text style={styles.subtitle}>{listings.length} listings available</Text>
            </View>
          </View>

          <View style={styles.searchWrap}>
            <View style={styles.searchBox}>
              <Text style={styles.searchIcon}>🔍</Text>
              <TextInput
                style={styles.searchInput}
                placeholder="Search fish, seller, zone..."
                placeholderTextColor={Colors.textDim}
                value={search}
                onChangeText={setSearch}
              />
            </View>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterRow}
            style={styles.filterContainer}
          >
            {FILTERS.map((filter) => (
              <TouchableOpacity
                key={filter.key}
                style={[
                  styles.filterPill,
                  activeFilter === filter.key && styles.filterPillActive,
                ]}
                onPress={() => setActiveFilter(filter.key)}
                activeOpacity={0.75}
              >
                <Text style={styles.filterIcon}>{filter.icon}</Text>
                <Text
                  style={activeFilter === filter.key ? styles.filterTextActive : styles.filterText}
                >
                  {filter.label}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.sortRowContent}
            style={styles.sortContainer}
          >
            {SORT_OPTIONS.map((option) => (
              <TouchableOpacity
                key={option.key}
                style={[
                  styles.sortPill,
                  sortOption === option.key && styles.sortPillActive,
                ]}
                onPress={() => setSortOption(option.key)}
                activeOpacity={0.75}
              >
                <Text style={styles.sortIcon}>{option.icon}</Text>
                <Text style={sortOption === option.key ? styles.sortTextActive : styles.sortText}>
                  {option.label}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        {loading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={Colors.green} />
          </View>
        ) : (
          <View style={styles.listingsList}>
            {filteredListings.length === 0 ? (
              <View style={styles.emptyState}>
                <Text style={styles.emptyTitle}>No listings found</Text>
                <Text style={styles.emptyText}>Try a different search or refresh the marketplace.</Text>
              </View>
            ) : (
              <>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>Popular Listings</Text>
                  <TouchableOpacity>
                    <Text style={styles.viewAllLink}>View all</Text>
                  </TouchableOpacity>
                </View>
                
                {filteredListings.map((item) => {
                  const freshness = freshnessMap[item.available_from] || freshnessMap.now;
                  const quality = qualityStyles[item.quality_grade] || qualityStyles.B;
                  
                  return (
                    <View key={item.id} style={styles.card}>
                      {/* Horizontal Card Layout */}
                      <View style={styles.cardContent}>
                        {/* Image on Left */}
                        <View style={styles.cardImageWrapper}>
                          {item.image_url ? (
                            <Image 
                              source={{ uri: `${API_URL}${item.image_url}` }} 
                              style={styles.cardImageLarge}
                            />
                          ) : (
                            <View style={styles.cardImagePlaceholder}>
                              <Text style={styles.cardIcon}>{getFishEmoji(item.fish_type)}</Text>
                            </View>
                          )}
                        </View>

                        {/* Details on Right */}
                        <View style={styles.cardDetails}>
                          <Text style={styles.cardFishName}>{item.fish_type}</Text>
                          <Text style={styles.cardSellerInfo}>
                            {item.fisherman_name} · {item.fisherman_zone || 'Unknown'}
                          </Text>
                          
                          {/* Grade Badge */}
                          <View style={[styles.cardQualityBadge, { backgroundColor: quality.bg }]}>
                            <Text style={[styles.cardQualityLabel, { color: quality.color }]}>
                              {quality.label}
                            </Text>
                          </View>

                          {/* Weight and Bids */}
                          <Text style={styles.cardWeightInfo}>
                            {item.quantity_kg} kg · {item.bids_count || 0} bids
                          </Text>

                          {/* Price */}
                          <Text style={styles.cardPrice}>
                            Rs {item.unit_price ? parseFloat(item.unit_price).toLocaleString() : 'N/A'}/1kg
                          </Text>

                          {/* Action Buttons Row */}
                          <View style={styles.cardActionRow}>
                            <TouchableOpacity 
                              style={styles.viewDetailsBtn}
                              onPress={() => navigation.navigate('ProductDetail', { item, user })}
                            >
                              <Text style={styles.viewDetailsBtnText}>
                                ▼ View More
                              </Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={[
                                styles.followBtn,
                                followedFishermen[item.fisherman_id] && styles.followBtnActive,
                              ]}
                              onPress={() => handleFollowPress(item.fisherman_id, item.fisherman_name)}
                            >
                              <Text
                                style={[
                                  styles.followBtnText,
                                  followedFishermen[item.fisherman_id] && styles.followBtnActiveText,
                                ]}
                              >
                                {followedFishermen[item.fisherman_id] ? '✓ Following' : '+ Follow'}
                              </Text>
                            </TouchableOpacity>
                          </View>
                        </View>
                      </View>
                    </View>
                );
              })}
              </>
            )}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: Colors.bgSecondary,
  },
  container: {
    flex: 1,
    overflow: 'hidden',
  },
  contentContainer: {
    paddingBottom: 120,
    paddingHorizontal: 0,
  },
  headerContainer: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.lg,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: Spacing.lg,
    gap: Spacing.md,
  },
  title: {
    color: Colors.textPrimary,
    fontFamily: FontFamily.heading,
    fontSize: 30,
  },
  subtitle: {
    color: Colors.textDim,
    fontFamily: FontFamily.body,
    fontSize: 13,
    marginTop: 6,
  },
  sortRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.sm,
    paddingRight: Spacing.md,
  },
  sortPill: {
    backgroundColor: Colors.bgSecondary,
    borderRadius: Radius.full,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: Colors.border,
    marginRight: Spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  sortPillActive: {
    backgroundColor: Colors.blue,
    borderColor: Colors.blue,
  },
  sortIcon: {
    fontSize: 13,
    marginRight: 1,
  },
  sortText: {
    color: Colors.textSecondary,
    fontFamily: FontFamily.body,
    fontSize: 12,
  },
  sortTextActive: {
    color: Colors.white,
    fontFamily: FontFamily.bodyMedium,
    fontSize: 12,
  },
  searchWrap: {
    marginBottom: Spacing.lg,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.bgSecondary,
    borderRadius: Radius.xxl,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  searchIcon: {
    fontSize: 16,
    marginRight: Spacing.sm,
  },
  searchInput: {
    flex: 1,
    fontFamily: FontFamily.body,
    fontSize: 14,
    color: Colors.textPrimary,
    minHeight: 40,
  },
  filterContainer: {
    paddingBottom: Spacing.sm,
  },
  filterRow: {
    paddingLeft: Spacing.lg,
    paddingRight: Spacing.lg,
    paddingBottom: Spacing.sm,
  },
  sortContainer: {
    paddingBottom: Spacing.lg,
  },
  sortRowContent: {
    paddingLeft: Spacing.lg,
    paddingRight: Spacing.lg,
    paddingBottom: Spacing.sm,
  },
  filterPill: {
    backgroundColor: Colors.bgPrimary,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.full,
    paddingHorizontal: 14,
    paddingVertical: 9,
    marginRight: Spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  filterPillActive: {
    backgroundColor: Colors.green,
    borderColor: Colors.green,
  },
  filterIcon: {
    fontSize: 13,
    marginRight: 1,
  },
  filterText: {
    color: Colors.textSecondary,
    fontFamily: FontFamily.body,
    fontSize: 11,
  },
  filterTextActive: {
    color: Colors.white,
    fontFamily: FontFamily.bodyMedium,
    fontSize: 11,
  },
  loadingWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    minHeight: 200,
  },
  listingsList: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.lg,
    overflow: 'hidden',
  },
  card: {
    backgroundColor: Colors.bgPrimary,
    borderRadius: Radius.xxl,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.lg,
    marginBottom: Spacing.lg,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 10 },
    elevation: 4,
    position: 'relative',
    overflow: 'hidden',
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 0,
    paddingVertical: Spacing.md,
    marginBottom: Spacing.md,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: Colors.textPrimary,
    fontFamily: FontFamily.heading,
    flex: 1,
  },
  viewAllLink: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.blue,
    fontFamily: FontFamily.bodyMedium,
    flexShrink: 1,
  },
  cardContent: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.lg,
    width: '100%',
  },
  cardImageWrapper: {
    width: 120,
    height: 120,
    borderRadius: Radius.xl,
    overflow: 'hidden',
    backgroundColor: Colors.bgSecondary,
    flexShrink: 0,
  },
  cardImageLarge: {
    width: 120,
    height: 120,
    borderRadius: Radius.xl,
    resizeMode: 'cover',
  },
  cardImagePlaceholder: {
    width: 120,
    height: 120,
    borderRadius: Radius.xl,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.blueLight,
  },
  cardDetails: {
    flex: 1,
    justifyContent: 'space-between',
    minWidth: 0,
  },
  cardFishName: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.textPrimary,
    fontFamily: FontFamily.heading,
    marginBottom: Spacing.sm,
    flexWrap: 'wrap',
  },
  cardSellerInfo: {
    fontSize: 13,
    color: Colors.textSecondary,
    fontFamily: FontFamily.body,
    marginBottom: Spacing.sm,
    flexWrap: 'wrap',
  },
  cardQualityBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.lg,
    marginBottom: Spacing.sm,
  },
  cardQualityLabel: {
    fontSize: 12,
    fontWeight: '600',
    fontFamily: FontFamily.bodyMedium,
  },
  cardWeightInfo: {
    fontSize: 12,
    color: Colors.textDim,
    fontFamily: FontFamily.body,
    marginBottom: Spacing.sm,
    flexWrap: 'wrap',
  },
  cardPrice: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.textPrimary,
    fontFamily: FontFamily.heading,
    marginBottom: Spacing.md,
    flexWrap: 'wrap',
  },
  cardActionRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    alignItems: 'center',
  },
  viewDetailsBtn: {
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    backgroundColor: Colors.blue,
    borderRadius: Radius.lg,
    alignSelf: 'flex-start',
  },
  viewDetailsBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.white,
    fontFamily: FontFamily.bodyMedium,
  },
  timeBadge: {
    position: 'absolute',
    top: Spacing.md,
    right: Spacing.md,
    backgroundColor: Colors.warningBg,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.lg,
    zIndex: 10,
  },
  timeBadgeText: {
    color: Colors.warning,
    fontFamily: FontFamily.bodyMedium,
    fontSize: 12,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  cardIconWrap: {
    width: 54,
    height: 54,
    borderRadius: Radius.xl,
    backgroundColor: Colors.blueLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.md,
  },
  cardIcon: { fontSize: 24 },
  cardImage: {
    width: 54,
    height: 54,
    borderRadius: Radius.xl,
  },
  cardHeaderText: { flex: 1 },
  fishName: {
    color: Colors.textPrimary,
    fontFamily: FontFamily.headingMedium,
    fontSize: 16,
    marginBottom: 2,
  },
  fishermanText: {
    color: Colors.textDim,
    fontFamily: FontFamily.body,
    fontSize: 12,
  },
  currentBidSection: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Colors.bgSecondary,
    borderRadius: Radius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  currentBidLabel: {
    color: Colors.textDim,
    fontFamily: FontFamily.body,
    fontSize: 11,
    marginBottom: 4,
  },
  currentBidPrice: {
    color: Colors.blue,
    fontFamily: FontFamily.headingMedium,
    fontSize: 18,
  },
  certBadge: {
    borderRadius: Radius.lg,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    alignItems: 'center',
  },
  certBadgeText: {
    color: Colors.greenDark,
    fontFamily: FontFamily.headingMedium,
    fontSize: 14,
  },
  certBadgeLabel: {
    color: Colors.greenDark,
    fontFamily: FontFamily.body,
    fontSize: 10,
  },
  priceSection: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Colors.bgSecondary,
    borderRadius: Radius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  priceLabel: {
    color: Colors.textDim,
    fontFamily: FontFamily.body,
    fontSize: 11,
    marginBottom: 4,
  },
  priceValue: {
    color: Colors.green,
    fontFamily: FontFamily.headingMedium,
    fontSize: 18,
  },
  totalPriceWrap: {
    alignItems: 'flex-end',
  },
  totalPriceLabel: {
    color: Colors.textDim,
    fontFamily: FontFamily.body,
    fontSize: 11,
    marginBottom: 4,
  },
  totalPrice: {
    color: Colors.green,
    fontFamily: FontFamily.headingMedium,
    fontSize: 16,
  },
  cardRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  qualityBadge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  qualityLabel: {
    fontFamily: FontFamily.bodyMedium,
    fontSize: 11,
  },
  fishKg: {
    color: Colors.textDim,
    fontFamily: FontFamily.bodyMedium,
    fontSize: 11,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  footerButtons: {
    flexDirection: 'row',
    gap: Spacing.sm,
    alignItems: 'center',
  },
  followBtn: {
    backgroundColor: Colors.bgSecondary,
    borderRadius: Radius.full,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  followBtnActive: {
    backgroundColor: Colors.blueMid,
    borderColor: Colors.blueMid,
  },
  followBtnText: {
    color: Colors.textSecondary,
    fontFamily: FontFamily.bodyMedium,
    fontSize: 11,
  },
  followBtnActiveText: {
    color: Colors.white,
  },
  tagWrap: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 6,
  },
  freshText: {
    color: Colors.textSecondary,
    fontFamily: FontFamily.bodyMedium,
    fontSize: 11,
  },
  orderBtn: {
    backgroundColor: Colors.green,
    borderRadius: Radius.xl,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  orderBtnText: {
    color: Colors.white,
    fontFamily: FontFamily.bodyMedium,
    fontSize: 12,
  },
  moreInfoBtn: {
    backgroundColor: Colors.blue,
    borderRadius: Radius.full,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  moreInfoBtnText: {
    color: Colors.white,
    fontFamily: FontFamily.bodyMedium,
    fontSize: 11,
  },
  expandedSection: {
    display: 'none', // Legacy - using ProductDetailScreen instead
  },
  infoHeader: {
    display: 'none', // Legacy - using ProductDetailScreen instead
  },
  infoHeaderTitle: {
    display: 'none', // Legacy
  },
  closeBtn: {
    display: 'none', // Legacy
  },
  closeBtnText: {
    display: 'none', // Legacy
  },
  infoCardGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginBottom: Spacing.lg,
  },
  infoCard: {
    width: '48%',
    backgroundColor: Colors.bgSecondary,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.md,
  },
  infoCardIcon: {
    fontSize: 28,
    marginBottom: Spacing.sm,
  },
  infoCardLabel: {
    color: Colors.textDim,
    fontFamily: FontFamily.body,
    fontSize: 11,
    marginBottom: 2,
  },
  infoCardValue: {
    color: Colors.textPrimary,
    fontFamily: FontFamily.bodyMedium,
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  infoGrid: {
    display: 'none', // Legacy - replaced with infoCardGrid
  },
  infoRow: {
    display: 'none', // Legacy - replaced with infoCard
  },
  infoItemStart: {
    display: 'none', // Legacy - replaced with infoCard
  },
  infoItemEnd: {
    display: 'none', // Legacy - replaced with infoCard
  },
  infoIcon: {
    display: 'none', // Legacy - replaced with infoCardIcon
  },
  infoLabel: {
    display: 'none', // Legacy - replaced with infoCardLabel
  },
  infoValue: {
    display: 'none', // Legacy - replaced with infoCardValue
  },
  sellerContactSection: {
    backgroundColor: Colors.bgSecondary,
    borderRadius: Radius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  sellerContactLabel: {
    color: Colors.textDim,
    fontFamily: FontFamily.body,
    fontSize: 12,
    marginBottom: Spacing.sm,
    fontWeight: '600',
  },
  contactRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  contactPhone: {
    color: Colors.textPrimary,
    fontFamily: FontFamily.bodyMedium,
    fontSize: 14,
    flex: 1,
    fontWeight: '600',
  },
  callButton: {
    backgroundColor: Colors.green,
    borderRadius: Radius.lg,
    paddingHorizontal: 18,
    paddingVertical: 12,
    marginLeft: Spacing.md,
  },
  callButtonText: {
    color: Colors.white,
    fontFamily: FontFamily.bodyMedium,
    fontSize: 12,
    fontWeight: '600',
  },
  orderButtonExpanded: {
    backgroundColor: Colors.blue,
    borderRadius: Radius.lg,
    paddingHorizontal: Spacing.lg,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: Spacing.md,
  },
  orderButtonExpandedText: {
    color: Colors.white,
    fontFamily: FontFamily.bodyMedium,
    fontSize: 15,
    fontWeight: '700',
  },
  trustBadgesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: Spacing.lg,
    gap: Spacing.sm,
  },
  trustBadge: {
    flex: 1,
    backgroundColor: Colors.bgSecondary,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trustBadgeIcon: {
    fontSize: 24,
    marginBottom: Spacing.xs,
  },
  trustBadgeLabel: {
    color: Colors.textSecondary,
    fontFamily: FontFamily.body,
    fontSize: 10,
    textAlign: 'center',
    fontWeight: '500',
  },
  emptyState: {
    marginTop: Spacing.xxl,
    paddingHorizontal: Spacing.lg,
    alignItems: 'center',
  },
  emptyTitle: {
    fontFamily: FontFamily.headingMedium,
    fontSize: 18,
    color: Colors.textPrimary,
    marginBottom: 8,
  },
  emptyText: {
    color: Colors.textDim,
    fontFamily: FontFamily.body,
    fontSize: 13,
    textAlign: 'center',
  },
});
