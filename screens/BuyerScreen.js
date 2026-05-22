import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  SafeAreaView,
  TouchableOpacity,
  StatusBar,
  RefreshControl,
  Modal,
  TextInput,
  Alert,
  ActivityIndicator,
  Image,
} from 'react-native';
import { Colors, FontFamily, Spacing, Radius } from '../theme/colors';
import { SectionHeader, Badge, StatCard, Divider } from '../components/UIComponents';
import WeatherForecastCard from '../components/WeatherForecastCard';
import API_CONFIG from '../config';

const API_URL = API_CONFIG.BASE_URL;

// ── Mock Data ──────────────────────────────────────────────────────
const PRICE_FORECAST = [
  { fish: 'Tuna',   price: 'Rs 850',  trend: '+4%', up: true },
  { fish: 'Seer',   price: 'Rs 1,200', trend: '+2%', up: true },
  { fish: 'Mullet', price: 'Rs 420',  trend: '-1%', up: false },
  { fish: 'Prawn',  price: 'Rs 1,800', trend: '+6%', up: true },
];

const QUICK_ACTIONS = [
  { icon: '🛒', label: 'Browse market', sub: 'Buy fresh catch', color: 'green', screen: 'Marketplace' },
  { icon: '📦', label: 'My orders',    sub: 'Track deliveries', color: 'blue',  screen: 'Home' },
  { icon: '🗺️', label: 'Nearby catch', sub: 'Local sellers',   color: 'green', screen: 'Marketplace' },
];

// ── Component ──────────────────────────────────────────────────────
export default function BuyerScreen({ navigation, route }) {
  const userParam = route?.params?.user || null;
  
  const [user, setUser] = useState(userParam);
  const [refreshing, setRefreshing] = useState(false);
  const [orders, setOrders] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [showPlaceOrderModal, setShowPlaceOrderModal] = useState(false);
  const [listings, setListings] = useState([]);
  const [followingCount, setFollowingCount] = useState(0);
  const [fishermanId, setFishermanId] = useState('');
  const [fishType, setFishType] = useState('');
  const [quantity, setQuantity] = useState('');
  const [unitPrice, setUnitPrice] = useState('');
  const [orderNote, setOrderNote] = useState('');
  const [placingOrder, setPlacingOrder] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedZone, setSelectedZone] = useState(userParam?.zone || 'Colombo');
  const [carouselIndex, setCarouselIndex] = useState(0);
  const [favorites, setFavorites] = useState(0);
  const [newAlerts, setNewAlerts] = useState(0);
  const [followingList, setFollowingList] = useState([]);
  const [favoritesList, setFavoritesList] = useState([]);
  const [weather, setWeather] = useState(null);
  const [weatherLoading, setWeatherLoading] = useState(false);

  useEffect(() => {
    // Fetch fresh user data from API (same logic as ProfileScreen)
    if (!userParam?.id) return;
    
    fetch(`${API_URL}/api/user/${userParam.id}`)
      .then(r => r.json())
      .then(data => { 
        if (data.success && data.user) {
          const userData = data.user;
          // Convert relative avatar path to full URL (just in case)
          if (userData.avatar && !userData.avatar.startsWith('http')) {
            userData.avatar = `${API_URL}${userData.avatar}`;
          }
          console.log('✅ Fetched user from API:', userData);
          console.log('Avatar URL:', userData.avatar);
          setUser(userData);
        }
      })
      .catch(err => console.error('Failed to fetch user:', err));

    fetchOrders();
    fetchListings();
    fetchFollowingCount();
    fetchFavoritesCount();
    fetchNewAlerts();
    fetchWeatherForZone(userParam?.zone || 'Colombo');
  }, [userParam?.id]);

  useEffect(() => {
    // fetch weather when selected zone changes
    fetchWeatherForZone(selectedZone);
  }, [selectedZone]);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([fetchOrders(), fetchListings(), fetchFollowingCount(), fetchFavoritesCount(), fetchNewAlerts()]);
    setRefreshing(false);
  };

  const fetchOrders = async () => {
    if (!user?.id) return;
    setLoadingOrders(true);
    try {
      const res = await fetch(`${API_URL}/api/orders/buyer/${user.id}`);
      if (res.ok) {
        const data = await res.json();
        setOrders(data.orders || []);
      }
    } catch (err) {
      console.error('Failed to load buyer orders:', err);
    } finally {
      setLoadingOrders(false);
    }
  };

  const fetchListings = async () => {
    try {
      const res = await fetch(`${API_URL}/api/listings`);
      const data = await res.json();
      if (data.success) {
        setListings(data.listings || []);
      }
    } catch (err) {
      console.error('Failed to load listings:', err);
    }
  };

  // Map some known zone names to lat/lon for Open-Meteo
  const ZONE_COORDS = {
    Negombo: { lat: 7.2149, lon: 79.8386 },
    Colombo: { lat: 6.9271, lon: 79.8612 },
    Galle: { lat: 6.0535, lon: 80.2210 },
    Matara: { lat: 5.9489, lon: 80.5350 },
    Hambantota: { lat: 6.1213, lon: 81.1215 },
    Trincomalee: { lat: 8.5681, lon: 81.2330 },
    Batticaloa: { lat: 7.7100, lon: 81.6780 },
    Jaffna: { lat: 9.6615, lon: 80.0255 },
    Chilaw: { lat: 7.5167, lon: 79.7833 },
    Puttalam: { lat: 7.5833, lon: 79.8333 },
  };

  const fetchWeatherForZone = async (zoneName) => {
    if (!zoneName) return;
    const coords = ZONE_COORDS[zoneName] || ZONE_COORDS['Colombo'];
    setWeatherLoading(true);
    try {
      // Fetch current weather (temperature, wind) from open-meteo
      const fwUrl = `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat}&longitude=${coords.lon}&current_weather=true&hourly=visibility&timezone=auto`;
      const fwRes = await fetch(fwUrl);
      const fw = await fwRes.json();

      // Fetch marine data (wave height) from marine API
      const marineUrl = `https://marine-api.open-meteo.com/v1/marine?latitude=${coords.lat}&longitude=${coords.lon}&hourly=wave_height&timezone=auto`;
      const mRes = await fetch(marineUrl);
      const mdata = await mRes.json();

      const temp = fw?.current_weather?.temperature ?? null;
      const wind_kmh = fw?.current_weather?.windspeed ?? null;
      const wind_kn = wind_kmh ? (wind_kmh / 1.852).toFixed(0) : null; // convert km/h to knots
      const visibility_m = fw?.hourly?.visibility ? fw.hourly.visibility[0] : null;
      const visibility_km = visibility_m ? (visibility_m / 1000).toFixed(1) : null;
      const wave_m = mdata?.hourly?.wave_height ? mdata.hourly.wave_height[0] : null;

      setWeather({
        zone: zoneName,
        temp,
        wind_kn,
        visibility_km,
        wave_m,
        condition: fw?.current_weather?.weathercode ?? null,
      });
    } catch (err) {
      console.warn('Weather fetch failed:', err);
      setWeather(null);
    } finally {
      setWeatherLoading(false);
    }
  };

  const fetchFollowingCount = async () => {
    if (!user?.id) return;
    try {
      const res = await fetch(`${API_URL}/api/buyer/${user.id}/following`);
      const data = await res.json();
      if (data.success && data.following) {
        setFollowingCount(data.following.length);
        setFollowingList(data.following);
      }
    } catch (err) {
      console.error('Failed to load following count:', err);
      setFollowingList([]);
    }
  };

  const fetchFavoritesCount = async () => {
    try {
      const res = await fetch(`${API_URL}/api/favorites/buyer/${user.id}`);
      if (!res.ok) {
        setFavorites(0);
        return;
      }
      const text = await res.text();
      if (!text) {
        setFavorites(0);
        return;
      }
      const data = JSON.parse(text);
      if (data.success && Array.isArray(data.favorites)) {
        setFavorites(data.favorites.length);
        setFavoritesList(data.favorites);
      }
    } catch (err) {
      console.warn('Favorites endpoint not available:', err);
      setFavorites(0);
      setFavoritesList([]);
    }
  };

  const fetchNewAlerts = async () => {
    try {
      const res = await fetch(`${API_URL}/api/buyer/${user.id}/alerts/unread`);
      if (!res.ok) {
        // Endpoint may not exist, just use 0
        setNewAlerts(0);
        return;
      }
      const text = await res.text();
      if (!text) {
        setNewAlerts(0);
        return;
      }
      const data = JSON.parse(text);
      if (data.success) {
        setNewAlerts(data.unreadCount || 0);
      }
    } catch (err) {
      console.warn('Alerts endpoint not available:', err);
      setNewAlerts(0);
    }
  };

  const handlePlaceOrder = async () => {
    if (!fishermanId || !fishType || !quantity || !unitPrice) {
      Alert.alert('Missing data', 'Please enter fisherman ID, fish type, quantity, and price.');
      return;
    }
    if (isNaN(Number(quantity)) || isNaN(Number(unitPrice))) {
      Alert.alert('Invalid number', 'Quantity and unit price must be numeric.');
      return;
    }

    setPlacingOrder(true);
    try {
      const res = await fetch(`${API_URL}/api/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fisherman_id: parseInt(fishermanId, 10),
          buyer_id: user.id,
          fish_type: fishType,
          quantity_kg: parseFloat(quantity),
          unit_price: parseFloat(unitPrice),
          order_date: new Date().toISOString().split('T')[0],
          notes: orderNote || null,
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        Alert.alert('Order placed', 'Your order has been sent to the fisherman.');
        setShowPlaceOrderModal(false);
        setFishermanId('');
        setFishType('');
        setQuantity('');
        setUnitPrice('');
        setOrderNote('');
        fetchOrders();
      } else {
        Alert.alert('Error', data.message || 'Failed to place order.');
      }
    } catch (err) {
      console.error('Place order error:', err);
      Alert.alert('Connection error', 'Could not send the order.');
    } finally {
      setPlacingOrder(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="light-content" backgroundColor={Colors.bgPrimary} />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={Colors.green}
          />
        }
      >
        {/* ── Top Header with Greeting and Notification ── */}
        <View style={styles.topBar}>
          <View style={styles.greetingContainer}>
            <Text style={styles.greeting}>Good Morning 👋</Text>
            <View style={styles.userNameRow}>
              <Text style={styles.username}>{user?.name ? `${user.name}` : 'Buyer'}</Text>
            </View>
            <View style={styles.locationRow}>
              <Text style={styles.locationIcon}>📍</Text>
              <Text style={styles.locationTextSmall}>{selectedZone}, LK</Text>
            </View>
          </View>
          <View style={styles.topRightIcons}>
            <View style={[styles.avatarBadge, styles.avatarAbsolute]}>
              {user?.avatar ? (
                <Image
                  source={{ uri: user.avatar }}
                  style={styles.avatarImage}
                />
              ) : (
                <Text style={styles.avatarText}>
                  {user?.name ? user.name.split(' ').map(n => n[0]).join('').toUpperCase() : 'K'}
                </Text>
              )}
            </View>
          </View>
        </View>

        {/* ── Promotional Banner ── */}
        <View style={styles.bannerCarousel}>
          <TouchableOpacity style={styles.bannerCard} activeOpacity={0.9}>
            <View style={styles.bannerContent}>
              <Text style={styles.bannerTitle}>Fresh Catch,{'\n'}Direct from Fishermen</Text>
              <Text style={styles.bannerSubtitle}>Quality seafood, better prices</Text>
              <TouchableOpacity style={styles.shopBtn}>
                <Text style={styles.shopBtnText}>Shop Now</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.bannerImageContainer}>
              <Text style={styles.bannerEmoji}>🎣</Text>
            </View>
          </TouchableOpacity>
        </View>

        {/* ── My Fishermen Network Section ── */}
        <View style={styles.networkSection}>
          <Text style={styles.networkTitle}>My fishermen network</Text>
          <View style={styles.statsContainer}>
            {/* Following Card */}
            <View style={styles.statCardNetwork}>
              <Text style={styles.statNumberNetwork}>{followingCount}</Text>
              <Text style={styles.statLabelNetwork}>Following</Text>
              <View style={styles.statInitials}>
                {followingList.length > 0 ? (
                  followingList.slice(0, 3).map((fisherman, idx) => {
                    const initials = fisherman.name 
                      ? fisherman.name.split(' ').map(n => n[0]).join('').toUpperCase() 
                      : 'F';
                    return (
                      <Text key={idx} style={styles.statInitial}>
                        {initials.substring(0, 2)}
                      </Text>
                    );
                  })
                ) : (
                  <Text style={styles.noDataText}>-</Text>
                )}
              </View>
            </View>

            {/* Favorites Card */}
            <View style={styles.statCardNetwork}>
              <Text style={styles.statNumberNetwork}>{favorites}</Text>
              <Text style={styles.statLabelNetwork}>Favourites</Text>
              <View style={styles.statInitials}>
                {favoritesList.length > 0 ? (
                  favoritesList.slice(0, 3).map((fisherman, idx) => {
                    const initials = fisherman.name 
                      ? fisherman.name.split(' ').map(n => n[0]).join('').toUpperCase() 
                      : 'F';
                    return (
                      <Text key={idx} style={styles.statInitial}>
                        {initials.substring(0, 2)}
                      </Text>
                    );
                  })
                ) : (
                  <Text style={styles.noDataText}>-</Text>
                )}
              </View>
            </View>

            {/* New Alerts Card */}
            <View style={[styles.statCardNetwork, styles.alertsCard]}>
              <Text style={[styles.statNumberNetwork, styles.alertNumber]}>{newAlerts}</Text>
              <Text style={styles.statLabelNetwork}>New alerts</Text>
              <Text style={styles.unreadText}>unread</Text>
            </View>
          </View>
        </View>

        {/* ── Weather Card ── */}
        <View style={styles.weatherSection}>
          <Text style={styles.sectionTitle} style={{marginBottom: Spacing.md}}>Marine Weather</Text>
          {weatherLoading ? (
            <View style={styles.weatherCard}>
              <ActivityIndicator size="large" color={Colors.greenMid} />
            </View>
          ) : weather ? (
            <View style={styles.weatherCard}>
              <View style={styles.weatherHeader}>
                <View>
                  <Text style={styles.weatherZone}>{weather.zone || 'Negombo Sea Zone'}</Text>
                  <Text style={styles.weatherStatus}>Calm – Safe to sail</Text>
                </View>
                <Text style={styles.weatherTemp}>{weather.temp ?? 28}°C</Text>
              </View>
              
              <View style={styles.weatherMetrics}>
                <View style={styles.weatherMetric}>
                  <Text style={styles.weatherMetricIcon}>〰️</Text>
                  <Text style={styles.weatherMetricValue}>{(weather.wave_m ?? 0.8).toFixed(1)} m</Text>
                  <Text style={styles.weatherMetricLabel}>Wave</Text>
                </View>
                
                <View style={styles.weatherMetric}>
                  <Text style={styles.weatherMetricIcon}>💨</Text>
                  <Text style={styles.weatherMetricValue}>{weather.wind_kn ? Math.round(weather.wind_kn * 1.852) : 12} km</Text>
                  <Text style={styles.weatherMetricLabel}>Wind</Text>
                </View>
                
                <View style={styles.weatherMetric}>
                  <Text style={styles.weatherMetricIcon}>👁️</Text>
                  <Text style={styles.weatherMetricValue}>{weather.visibility_km ?? 8} km</Text>
                  <Text style={styles.weatherMetricLabel}>Vis</Text>
                </View>
              </View>
            </View>
          ) : (
            <View style={styles.weatherCard}>
              <Text style={styles.noDataText}>Unable to load weather data</Text>
            </View>
          )}
        </View>

        {/* ── Quick Actions Grid (3x2) ── */}
        <View style={styles.quickActionsSection}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Quick Actions</Text>
            <TouchableOpacity>
              <Text style={styles.viewAllLink}>View all</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.quickActionsGrid}>
            {/* Browse Market Card */}
            <TouchableOpacity
              style={styles.quickActionCard}
              onPress={() => navigation.navigate('Marketplace', { user })}
              activeOpacity={0.75}
            >
              <View style={styles.quickCardHeader}>
                <Text style={styles.quickCardIcon}>🛒</Text>
              </View>
              <Text style={styles.quickCardTitle}>Browse Market</Text>
              <Text style={styles.quickCardSub}>{listings.length} listings</Text>
            </TouchableOpacity>

            {/* AI Forecast Card */}
            <TouchableOpacity
              style={styles.quickActionCard}
              onPress={() => navigation.navigate('AIForecast')}
              activeOpacity={0.75}
            >
              <View style={styles.quickCardHeader}>
                <Text style={styles.quickCardIcon}>📊</Text>
              </View>
              <Text style={styles.quickCardTitle}>AI Forecast</Text>
              <Text style={styles.quickCardSub}>Price trends</Text>
            </TouchableOpacity>

            {/* Community Card */}
            <TouchableOpacity
              style={styles.quickActionCard}
              onPress={() => navigation.navigate('Community')}
              activeOpacity={0.75}
            >
              <View style={styles.quickCardHeader}>
                <Text style={styles.quickCardIcon}>👥</Text>
              </View>
              <Text style={styles.quickCardTitle}>Community</Text>
              <Text style={styles.quickCardSub}>{followingCount} following</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* ── Live Market Prices Section ── */}
        <View style={styles.liveMarketSection}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Live Market Prices</Text>
            <TouchableOpacity onPress={() => navigation.navigate('Marketplace')}>
              <Text style={styles.viewAllLink}>View all</Text>
            </TouchableOpacity>
          </View>
          <ScrollView 
            horizontal 
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.pricesCarousel}
          >
            {listings.length > 0 ? (
              listings.slice(0, 5).map((listing) => (
                <TouchableOpacity
                  key={listing.id}
                  style={styles.priceCard}
                  onPress={() => navigation.navigate('ProductDetail', { item: listing, user })}
                  activeOpacity={0.8}
                >
                  {listing.image_url ? (
                    <Image 
                      source={{ uri: `${API_URL}${listing.image_url}` }}
                      style={styles.priceCardImage}
                    />
                  ) : (
                    <View style={styles.priceCardImagePlaceholder}>
                      <Text style={styles.priceCardEmoji}>
                        {listing.fish_type.includes('Prawn') || listing.fish_type.includes('prawn') ? '🦐' :
                         listing.fish_type.includes('Crab') || listing.fish_type.includes('crab') ? '🦀' :
                         listing.fish_type.includes('Tuna') || listing.fish_type.includes('tuna') ? '🐟' : '🐠'}
                      </Text>
                    </View>
                  )}
                  <View style={styles.priceCardContent}>
                    <Text style={styles.priceCardName} numberOfLines={1}>{listing.fish_type}</Text>
                    <Text style={styles.priceCardPrice}>
                      Rs {listing.unit_price ? parseFloat(listing.unit_price).toLocaleString('en-IN', { maximumFractionDigits: 0 }) : 'N/A'}/kg
                    </Text>
                  </View>
                </TouchableOpacity>
              ))
            ) : (
              <Text style={styles.noListingsText}>No listings available</Text>
            )}
          </ScrollView>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { 
    flex: 1, 
    backgroundColor: Colors.bgPrimary,
    paddingTop: 0,
  },
  scroll: { flex: 1 },
  content: { 
    paddingHorizontal: Spacing.lg, 
    paddingTop: Spacing.sm, 
    paddingBottom: Spacing.lg,
  },

  // Top bar
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.md,
  },
  greetingContainer: {
    justifyContent: 'flex-start',
  },
  greeting: {
    color: '#4CAF50',
    fontFamily: FontFamily.body,
    fontSize: 12,
    letterSpacing: 0.5,
    fontWeight: '600',
    marginBottom: Spacing.xs,
  },
  userNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  username: {
    color: Colors.textPrimary,
    fontFamily: FontFamily.heading,
    fontSize: 24,
    marginTop: 2,
    fontWeight: '700',
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
    gap: 6,
  },
  locationIcon: {
    fontSize: 16,
    color: '#E84C3D',
  },
  locationTextSmall: {
    color: '#999999',
    fontFamily: FontFamily.body,
    fontSize: 12,
    fontWeight: '500',
  },
  topRightIcons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  avatarBadge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.blue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: Colors.white,
    fontFamily: FontFamily.heading,
    fontSize: 14,
    fontWeight: '700',
  },
  avatarImage: {
    width: 40,
    height: 40,
    borderRadius: 20,
    resizeMode: 'cover',
  },

  // Promotional Banner
  bannerCarousel: {
    marginBottom: Spacing.lg,
  },
  bannerCard: {
    flexDirection: 'row',
    backgroundColor: '#1E5A96',
    borderRadius: Radius.xl,
    overflow: 'hidden',
    padding: Spacing.lg,
    minHeight: 140,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 5,
  },
  bannerContent: {
    flex: 1,
    justifyContent: 'center',
  },
  bannerTitle: {
    color: Colors.white,
    fontFamily: FontFamily.heading,
    fontSize: 18,
    fontWeight: '700',
    marginBottom: Spacing.sm,
    lineHeight: 24,
  },
  bannerSubtitle: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontFamily: FontFamily.body,
    fontSize: 12,
    marginBottom: Spacing.md,
    lineHeight: 16,
  },
  shopBtn: {
    backgroundColor: Colors.white,
    borderRadius: Radius.lg,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    alignSelf: 'flex-start',
  },
  shopBtnText: {
    color: '#1E5A96',
    fontFamily: FontFamily.headingMedium,
    fontSize: 12,
    fontWeight: '600',
  },
  bannerImageContainer: {
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: Spacing.md,
  },
  bannerEmoji: {
    fontSize: 50,
  },

  // Network Section
  networkSection: {
    marginBottom: Spacing.lg,
  },
  networkTitle: {
    color: Colors.textPrimary,
    fontFamily: FontFamily.heading,
    fontSize: 14,
    fontWeight: '600',
    marginBottom: Spacing.md,
  },
  statsContainer: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  statCardNetwork: {
    flex: 1,
    backgroundColor: Colors.bgCard,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statNumberNetwork: {
    color: Colors.textPrimary,
    fontFamily: FontFamily.heading,
    fontSize: 24,
    fontWeight: '700',
    marginBottom: Spacing.xs,
  },
  statLabelNetwork: {
    color: Colors.textDim,
    fontFamily: FontFamily.body,
    fontSize: 11,
    marginBottom: Spacing.sm,
  },
  statInitials: {
    flexDirection: 'row',
    gap: 4,
  },
  statInitial: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: Colors.blue,
    color: Colors.white,
    fontFamily: FontFamily.bodyMedium,
    fontSize: 8,
    fontWeight: '700',
    textAlign: 'center',
    textAlignVertical: 'center',
  },
  noDataText: {
    color: Colors.textDim,
    fontFamily: FontFamily.body,
    fontSize: 12,
  },
  alertsCard: {
    backgroundColor: '#FFF3E0',
    borderColor: '#FFE0B2',
  },
  alertNumber: {
    color: Colors.warning,
  },
  unreadText: {
    color: Colors.textDim,
    fontFamily: FontFamily.body,
    fontSize: 10,
    marginTop: Spacing.xs,
  },

  // Quick Actions Grid (3x2)
  quickActionsSection: {
    marginBottom: Spacing.lg,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  sectionTitle: {
    color: Colors.textPrimary,
    fontFamily: FontFamily.heading,
    fontSize: 16,
    fontWeight: '700',
  },
  viewAllLink: {
    color: Colors.blue,
    fontFamily: FontFamily.bodyMedium,
    fontSize: 12,
    fontWeight: '600',
  },
  quickActionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.md,
    justifyContent: 'space-between',
  },
  quickActionCard: {
    width: '31%',
    backgroundColor: Colors.bgCard,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.lg,
    justifyContent: 'flex-start',
    minHeight: 140,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  quickCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: Spacing.md,
  },
  quickCardIcon: {
    fontSize: 32,
  },
  quickCardBadge: {
    backgroundColor: Colors.blueLight,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 5,
    borderRadius: Radius.full,
  },
  quickCardBadgeText: {
    color: Colors.white,
    fontFamily: FontFamily.bodyMedium,
    fontSize: 11,
    fontWeight: '700',
  },
  quickCardTitle: {
    color: Colors.textPrimary,
    fontFamily: FontFamily.headingMedium,
    fontSize: 14,
    marginBottom: Spacing.xs,
    fontWeight: '600',
  },
  quickCardSub: {
    color: Colors.textDim,
    fontFamily: FontFamily.body,
    fontSize: 11,
  },

  // Live Market Prices Section
  liveMarketSection: {
    marginBottom: Spacing.lg,
  },
  pricesCarousel: {
    gap: Spacing.md,
    paddingRight: Spacing.lg,
  },
  priceCard: {
    width: 140,
    backgroundColor: Colors.bgCard,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  priceCardImage: {
    width: '100%',
    height: 120,
    resizeMode: 'cover',
  },
  priceCardImagePlaceholder: {
    width: '100%',
    height: 120,
    backgroundColor: Colors.blueLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  priceCardEmoji: {
    fontSize: 40,
  },
  priceCardContent: {
    padding: Spacing.md,
  },
  priceCardName: {
    color: Colors.textPrimary,
    fontFamily: FontFamily.headingMedium,
    fontSize: 13,
    fontWeight: '600',
    marginBottom: Spacing.xs,
  },
  priceCardPrice: {
    color: Colors.green,
    fontFamily: FontFamily.heading,
    fontSize: 14,
    fontWeight: '700',
  },
  noListingsText: {
    color: Colors.textDim,
    fontFamily: FontFamily.body,
    fontSize: 13,
    padding: Spacing.lg,
  },

  // Weather Section
  weatherSection: {
    marginBottom: Spacing.lg,
  },
  weatherCard: {
    backgroundColor: '#E8F7F0',
    borderRadius: Radius.xl,
    borderWidth: 0,
    padding: Spacing.lg,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  weatherHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: Spacing.lg,
  },
  weatherZone: {
    color: '#1B6B52',
    fontFamily: FontFamily.headingMedium,
    fontSize: 16,
    fontWeight: '600',
    marginBottom: Spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
  },
  weatherStatus: {
    color: '#2D8F6F',
    fontFamily: FontFamily.body,
    fontSize: 12,
    fontWeight: '500',
  },
  weatherTemp: {
    color: '#1B1B1B',
    fontFamily: FontFamily.heading,
    fontSize: 36,
    fontWeight: '700',
  },
  weatherMetrics: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingHorizontal: Spacing.md,
  },
  weatherMetric: {
    alignItems: 'center',
    gap: Spacing.xs,
  },
  weatherMetricIcon: {
    fontSize: 24,
  },
  weatherMetricValue: {
    color: '#1B1B1B',
    fontFamily: FontFamily.heading,
    fontSize: 13,
    fontWeight: '700',
  },
  weatherMetricLabel: {
    color: '#7A8FA0',
    fontFamily: FontFamily.body,
    fontSize: 10,
    fontWeight: '500',
  },
});
