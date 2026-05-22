import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  SafeAreaView, StatusBar, ScrollView, Modal, TextInput, Alert, Switch, Image, Linking,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import ProfileScreen from './ProfileScreen';
import WeatherForecastCard from '../components/WeatherForecastCard';
import MarineWeatherCard from '../components/MarineWeatherCard';
import CommunityScreen from './CommunityScreen';
import ChatScreen from './ChatScreen';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import API_CONFIG from '../config';
import { getCurrentWeather } from '../services/weatherService';

const API_URL = API_CONFIG.BASE_URL;


// ── HOME TAB ──────────────────────────────────────────────────────────────────
const HomeTab = ({ navigation, route }) => {
  const user = route?.params?.user || null;
  // Get navigation from the HomeStack navigator via route.params or through the screen navigation
  const [activeListings, setActiveListings] = useState(0);
  const [ordersCount, setOrdersCount] = useState(0);
  const [earnings, setEarnings] = useState(0);
  const [recentActivity, setRecentActivity] = useState([]);
  const [followingBuyersCount, setFollowingBuyersCount] = useState(0);
  const [followersCount, setFollowersCount] = useState(0);
  const [newAlertsCount, setNewAlertsCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [weatherAlertShown, setWeatherAlertShown] = useState(false);

  // Fish icons mapping
  const getFishIcon = (fishType) => {
    const type = fishType?.toLowerCase() || '';
    if (type.includes('prawn') || type.includes('shrimp')) return '🦐';
    if (type.includes('tuna')) return '🐟';
    if (type.includes('seer') || type.includes('mackerel')) return '🐠';
    if (type.includes('crab')) return '🦀';
    if (type.includes('squid') || type.includes('octopus')) return '🦑';
    return '🐟';
  };

  // Format date to relative time
  const getRelativeTime = (date) => {
    const now = new Date();
    const diffMs = now - new Date(date);
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays}d ago`;
    return new Date(date).toLocaleDateString();
  };

  const fetchHomeData = async () => {
    if (!user?.id) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);

      // Fetch active listings
      const listingsRes = await fetch(`${API_URL}/api/listings/fisherman/${user.id}`);
      const listingsData = await listingsRes.json();
      const activeListing = listingsData.success ? (listingsData.listings || []).filter(l => l.status === 'active').length : 0;
      setActiveListings(activeListing);

      // Fetch orders count
      const ordersRes = await fetch(`${API_URL}/api/orders/fisherman/${user.id}`);
      const ordersData = await ordersRes.json();
      const orderCount = ordersData.success ? (ordersData.orders || []).length : 0;
      setOrdersCount(orderCount);

      // Fetch earnings from operations summary
      const summaryRes = await fetch(`${API_URL}/api/operations/summary/${user.id}`);
      const summaryData = await summaryRes.json();
      if (summaryData.success) {
        setEarnings(Math.round(summaryData.summary?.revenue || 0));
      }

      // Build recent activity from both listings and orders
      const activity = [];

      // Add recent listings
      if (listingsData.success && listingsData.listings) {
        listingsData.listings
          .slice(0, 5) // Get most recent 5
          .forEach(listing => {
            activity.push({
              id: `listing-${listing.id}`,
              title: `${listing.fish_type} — ${listing.quantity_kg} kg`,
              sub: `Listed ${getRelativeTime(listing.created_at)}`,
              icon: getFishIcon(listing.fish_type),
              image_url: listing.image_url,
              status: listing.status === 'active' ? 'Live' : 'Inactive',
              statusColor: listing.status === 'active' ? '#17a97a' : '#9ca3af',
            });
          });
      }

      // Add recent orders
      if (ordersData.success && ordersData.orders) {
        ordersData.orders
          .slice(0, 3) // Get most recent 3
          .forEach(order => {
            activity.push({
              id: `order-${order.id}`,
              title: `${order.fish_type} — ${order.quantity_kg} kg`,
              sub: 'Order received',
              icon: getFishIcon(order.fish_type),
              status: order.status === 'completed' ? 'Sold' : 'Pending',
              statusColor: order.status === 'completed' ? '#1a7fc4' : '#f59e0b',
            });
          });
      }

      // Sort by most recent and limit to 5 total
      setRecentActivity(activity.slice(0, 5));

      // Fetch following buyers count (buyers this fisherman follows)
      try {
        const fRes = await fetch(`${API_URL}/api/fisherman/${user.id}/following`);
        if (fRes.ok) {
          const fData = await fRes.json();
          if (fData.success && Array.isArray(fData.following)) {
            setFollowingBuyersCount(fData.following.length);
          }
        }
      } catch (err) {
        console.warn('Failed to fetch following buyers:', err);
      }

      // Fetch followers count (buyers who follow this fisherman)
      try {
        const folRes = await fetch(`${API_URL}/api/fisherman/${user.id}/followers`);
        if (folRes.ok) {
          const folData = await folRes.json();
          if (folData.success && Array.isArray(folData.followers)) {
            setFollowersCount(folData.followers.length);
          }
        }
      } catch (err) {
        console.warn('Failed to fetch followers count:', err);
      }

      // Fetch unread alerts for fisherman
      try {
        const aRes = await fetch(`${API_URL}/api/fisherman/${user.id}/alerts/unread`);
        if (aRes.ok) {
          const aData = await aRes.json();
          if (aData.success) setNewAlertsCount(aData.unreadCount || 0);
        }
      } catch (err) {
        console.warn('Failed to fetch fisherman alerts:', err);
      }
    } catch (err) {
      console.warn('Failed to fetch home data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHomeData();
    // Refresh every 30 seconds
    const interval = setInterval(fetchHomeData, 30000);
    return () => clearInterval(interval);
  }, [user?.id]);

  // Weather alert popup on login (DISABLED)
  
  /*
  useEffect(() => {
    if (!user?.id || weatherAlertShown) return;

    const showWeatherAlert = async () => {
      try {
        const zone = user?.zone || 'Colombo';
        const coords = {
          'Colombo': { lat: 6.9271, lon: 79.8612 },
          'Negombo': { lat: 7.2089, lon: 79.8495 },
          'Galle': { lat: 6.0535, lon: 80.2170 },
          'Trincomalee': { lat: 8.5874, lon: 81.2974 },
          'Jaffna': { lat: 9.6615, lon: 80.0255 },
        };
        
        const location = coords[zone] || coords['Colombo'];
        const weatherRes = await fetch(
          `https://api.open-meteo.com/v1/forecast?latitude=${location.lat}&longitude=${location.lon}&current=temperature_2m,wind_speed_10m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=Asia/Colombo`
        );
        
        if (weatherRes.ok) {
          const weatherData = await weatherRes.json();
          const current = weatherData.current;
          
          if (current) {
            const temp = Math.round(current.temperature_2m);
            const windSpeed = Math.round(current.wind_speed_10m);
            const weatherDesc = getWeatherDescription(current.weather_code);
            
            Alert.alert(
              '🌊 Today\'s Sea Conditions',
              `Location: ${zone}\n\n` +
              `🌡️ Temperature: ${temp}°C\n` +
              `💨 Wind Speed: ${windSpeed} km/h\n` +
              `${weatherDesc}\n\n` +
              `${windSpeed > 30 ? '⚠️ High winds - Be careful!' : windSpeed > 15 ? '⚡ Moderate winds' : '✅ Calm conditions'}`,
              [
                { text: 'Got it', onPress: () => setWeatherAlertShown(true) },
                { text: 'See Forecast', onPress: () => { setWeatherAlertShown(true); navigation.navigate('Weather'); } }
              ]
            );
          }
        }
      } catch (err) {
        console.warn('Weather alert error:', err);
      }
    };

    showWeatherAlert();
  }, [user?.id, weatherAlertShown]);
  */

  // Helper function to describe weather code
  const getWeatherDescription = (code) => {
    const weatherCodes = {
      0: '☀️ Clear sky',
      1: '🌤️ Mostly clear',
      2: '⛅ Partly cloudy',
      3: '☁️ Overcast',
      45: '🌫️ Foggy',
      48: '🌫️ Fog with rime',
      51: '🌧️ Light drizzle',
      53: '🌧️ Moderate drizzle',
      55: '🌧️ Heavy drizzle',
      61: '🌧️ Light rain',
      63: '🌧️ Moderate rain',
      65: '⛈️ Heavy rain',
      80: '🌧️ Light showers',
      81: '🌧️ Moderate showers',
      82: '⛈️ Heavy showers',
      95: '⛈️ Thunderstorm',
      96: '⛈️ Thunderstorm with hail',
      99: '⛈️ Thunderstorm with hail',
    };
    return weatherCodes[code] || '📍 Weather data';
  };

  return (
    <ScrollView style={tabs.scroll} showsVerticalScrollIndicator={false}>
      <View style={tabs.banner}>
        <View>
          <Text style={tabs.bannerGreet}>Good morning 👋</Text>
          <Text style={tabs.bannerName}>{user?.name || 'Fisherman'}</Text>
          <Text style={tabs.bannerZone}>📍 {user?.zone || 'Negombo'}</Text>
        </View>
        <View style={{ alignItems: 'center' }}>
          <View style={tabs.avatarBadge}>
            {user?.avatar ? (
              <Image source={{ uri: user.avatar.startsWith('http') ? user.avatar : `${API_URL}${user.avatar}` }} style={tabs.avatarImage} />
            ) : (
              <Text style={tabs.avatarText}>{user?.name ? user.name.split(' ').map(n => n[0]).join('').toUpperCase() : 'F'}</Text>
            )}
          </View>
          <View style={{ height: 8 }} />
          <View style={tabs.boatBadge}>
            <Text style={tabs.boatEmoji}>⛵</Text>
            <Text style={tabs.boatId}>{user?.boat_id || '—'}</Text>
          </View>
        </View>
      </View>

      {/* Network / Alerts Summary Card */}
      <View style={tabs.networkSection}>
        <View style={tabs.networkCard}>
          <View style={tabs.networkItem}>
            <Text style={tabs.networkIcon}>👥</Text>
            <Text style={tabs.networkNumber}>{followingBuyersCount}</Text>
            <Text style={tabs.networkLabel}>Following</Text>
          </View>

          <View style={tabs.networkDivider} />

          <View style={tabs.networkItem}>
            <Text style={tabs.networkIcon}>❤️</Text>
            <Text style={tabs.networkNumber}>{followersCount}</Text>
            <Text style={tabs.networkLabel}>Followers</Text>
          </View>

          <View style={tabs.networkDivider} />

          <View style={tabs.networkItem}>
            <Text style={tabs.networkIcon}>🔔</Text>
            <Text style={tabs.networkNumber}>{newAlertsCount}</Text>
            <Text style={tabs.networkLabel}>New alerts</Text>
          </View>
        </View>
      </View>

      {/* AI Price Forecast Button */}
      <TouchableOpacity
        style={tabs.aiPriceButton}
        onPress={() => {
          // Navigate to AIForecast screen
          navigation.navigate('AIForecast', { user });
        }}
      >
        <View style={tabs.aiButtonContent}>
          <View style={tabs.aiButtonIconBox}>
            <Text style={tabs.aiButtonIcon}>🔮</Text>
          </View>
          <View style={tabs.aiButtonTextBox}>
            <Text style={tabs.aiButtonTitle}>AI Price Forecast</Text>
            <Text style={tabs.aiButtonSubtitle}>Get smart price suggestions</Text>
          </View>
          <Text style={tabs.aiButtonArrow}>→</Text>
        </View>
      </TouchableOpacity>

      {/* Marine Weather Card (compact) */}
      <MarineWeatherCard zone={user?.zone || 'Colombo'} />

      {/* Sea Forecast Button (full modal) */}
      <WeatherForecastCard userZone={user?.zone || 'Negombo'} user={user} />

      <Text style={tabs.sectionTitle}>Today's Overview</Text>
      <View style={tabs.statsRow}>
        {[
          { label: 'Active Listings', value: activeListings.toString(),     icon: '🐟', color: '#1a7fc4' },
          { label: 'Orders',          value: ordersCount.toString(),     icon: '📦', color: '#17a97a' },
          { label: 'Earnings (LKR)',  value: earnings.toLocaleString('en-US'), icon: '💰', color: '#f59e0b' },
        ].map((s, i) => (
          <View key={i} style={[tabs.statCard, { borderTopColor: s.color }]}>
            <Text style={tabs.statIcon}>{s.icon}</Text>
            <Text style={[tabs.statValue, { color: s.color }]}>{s.value}</Text>
            <Text style={tabs.statLabel}>{s.label}</Text>
          </View>
        ))}
      </View>

      <Text style={tabs.sectionTitle}>Recent Activity</Text>
      {recentActivity.length > 0 ? (
        recentActivity.map((item, i) => (
          <View key={item.id || i} style={tabs.activityCard}>
            {item.image_url ? (
              <Image
                source={{ uri: `${API_URL}${item.image_url}` }}
                style={tabs.activityImage}
              />
            ) : (
              <View style={tabs.activityIconContainer}>
                <Text style={tabs.activityIcon}>{item.icon}</Text>
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Text style={tabs.activityTitle}>{item.title}</Text>
              <Text style={tabs.activitySub}>{item.sub}</Text>
            </View>
            <View style={[tabs.statusBadge, { backgroundColor: item.statusColor + '20' }]}>
              <Text style={[tabs.statusText, { color: item.statusColor }]}>{item.status}</Text>
            </View>
          </View>
        ))
      ) : (
        <View style={{ paddingVertical: 20, alignItems: 'center' }}>
          <Text style={{ color: '#9ca3af', fontSize: 14 }}>No recent activity</Text>
        </View>
      )}
      <View style={{ height: 30 }} />
    </ScrollView>
  );
};

// ── MARKET TAB ────────────────────────────────────────────────────────────────
const MarketTab = ({ user }) => {
  const [listingStep, setListingStep] = useState(0); // 0 = landing page, 1-5 = listing flow
  const [formData, setFormData] = useState({
    fishType: '',
    quantity: '',
    gradeIndex: 1,
    zone: user?.zone || '',
    pricePerKg: '',
    listingType: 'fixed',
    minOrderQty: '5',
    deliveryMethod: 'pickup',
    pickupLocation: '',
    availableFrom: 'now',
    expiresIn: '24',
    showMobileBuyers: true,
    certifiedQuality: false,
    fishImage: null,
  });
  const [listings, setListings] = useState([]);
  const [viewMode, setViewMode] = useState('all'); // 'all' or 'mine'
  const [allCount, setAllCount] = useState(0);
  const [myCount, setMyCount] = useState(0);
  const [editingListingId, setEditingListingId] = useState(null);
  const [openActionId, setOpenActionId] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOption, setSortOption] = useState('Default');
  const [zones, setZones] = useState([]);
  const [zonesLoading, setZonesLoading] = useState(true);
  const [zoneModalVisible, setZoneModalVisible] = useState(false);
  const [loading, setLoading] = useState(false);

  const fetchMarketListings = async (forUserId = null) => {
    try {
      const url = forUserId ? `${API_URL}/api/listings/fisherman/${forUserId}` : `${API_URL}/api/listings`;
      const response = await fetch(url);
      const data = await response.json();
      if (data.success) {
        setListings(data.listings || []);
        if (forUserId) {
          setMyCount((data.listings || []).length);
        } else {
          setAllCount((data.listings || []).length);
        }
      }
    } catch (err) {
      console.warn('Failed to load marketplace listings:', err);
    }
  };

  const fetchZones = async () => {
    setZonesLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/zones`);
      const data = await res.json();
      if (Array.isArray(data)) {
        setZones(data);
      } else if (data.success && Array.isArray(data.zones)) {
        setZones(data.zones);
      }
    } catch (err) {
      console.warn('Failed to load zones:', err);
    } finally {
      setZonesLoading(false);
    }
  };

  useEffect(() => {
    // Load all listings count + initial list
    fetchMarketListings();
    fetchZones();
  }, []);

  useEffect(() => {
    // When switching viewMode, fetch appropriate listings
    if (viewMode === 'all') {
      fetchMarketListings();
    } else if (viewMode === 'mine' && user?.id) {
      fetchMarketListings(user.id);
    }
  }, [viewMode, user]);

  const pickFishImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission required', 'Please allow access to your photo library.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.7,
    });

    if (!result.canceled && result.assets?.length > 0) {
      setFormData({ ...formData, fishImage: result.assets[0].uri });
    }
  };

  const FISH_TYPES = ['Yellow Fin Tuna', 'Seer Fish', 'Tiger Prawn', 'Mullet', 'Lobster', 'Squid', 'Mud Crab', 'Other'];
  const GRADES = [
    { label: 'Grade A Premium', abbr: 'A' },
    { label: 'Grade B Good', abbr: 'B' },
    { label: 'Grade C Standard', abbr: 'C' },
  ];
  const QUICK_WEIGHTS = [5, 10, 20, 50, 100];
  const QUICK_PRICES = [400, 650, 850, 1200, 1800];

  const handleListingSubmit = async () => {
    if (!formData.fishType || !formData.quantity || !formData.zone || !formData.pricePerKg) {
      Alert.alert('Error', 'Please fill all required fields');
      return;
    }
    try {
      setLoading(true);
      if (editingListingId) {
        // Update existing listing via PUT (no image upload here)
        const payload = {
          fish_type: formData.fishType,
          quantity_kg: parseFloat(formData.quantity).toString(),
          quality_grade: GRADES[formData.gradeIndex].abbr,
          catch_zone: formData.zone,
          unit_price: parseFloat(formData.pricePerKg).toString(),
          listing_type: formData.listingType,
          min_order_kg: parseFloat(formData.minOrderQty).toString(),
          delivery_method: formData.deliveryMethod,
          pickup_location: formData.pickupLocation || '',
          available_from: formData.availableFrom,
          expires_in: parseInt(formData.expiresIn, 10).toString(),
          status: 'active',
        };
        const response = await fetch(`${API_URL}/api/listings/${editingListingId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await response.json();
        if (data.success) {
          Alert.alert('Success', 'Listing updated.');
          setListingStep(5);
          setEditingListingId(null);
          if (viewMode === 'mine' && user?.id) fetchMarketListings(user.id); else fetchMarketListings();
        } else {
          Alert.alert('Error', data.message || 'Failed to update listing');
        }
      } else {
        const form = new FormData();
        form.append('fisherman_id', user.id.toString());
        form.append('fish_type', formData.fishType);
        form.append('quantity_kg', parseFloat(formData.quantity).toString());
        form.append('quality_grade', GRADES[formData.gradeIndex].abbr);
        form.append('catch_zone', formData.zone);
        form.append('unit_price', parseFloat(formData.pricePerKg).toString());
        form.append('listing_type', formData.listingType);
        form.append('min_order_kg', parseFloat(formData.minOrderQty).toString());
        form.append('delivery_method', formData.deliveryMethod);
        form.append('pickup_location', formData.pickupLocation || '');
        form.append('available_from', formData.availableFrom);
        form.append('expires_in', parseInt(formData.expiresIn, 10).toString());
        form.append('status', 'active');
        if (formData.fishImage) {
          const uriParts = formData.fishImage.split('.');
          const fileType = uriParts[uriParts.length - 1];
          form.append('image', {
            uri: formData.fishImage,
            name: `fish.${fileType}`,
            type: `image/${fileType}`,
          });
        }

        const response = await fetch(`${API_URL}/api/listings`, {
          method: 'POST',
          body: form,
        });
        const data = await response.json();
        if (data.success) {
          Alert.alert('Success', 'Your catch is now listed on the marketplace!');
          setListingStep(5);
        } else {
          Alert.alert('Error', data.message || 'Failed to create listing');
        }
      }
    } catch (err) {
      Alert.alert('Error', 'Network error');
    } finally {
      setLoading(false);
    }
  };

  const handleStopShowing = async (listingId) => {
    try {
      setLoading(true);
      const res = await fetch(`${API_URL}/api/listings/${listingId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'inactive' }),
      });
      const d = await res.json();
      if (d.success) {
        Alert.alert('Success', 'Listing hidden');
        if (viewMode === 'mine' && user?.id) fetchMarketListings(user.id); else fetchMarketListings();
      } else {
        Alert.alert('Error', d.message || 'Failed to update listing');
      }
    } catch (err) {
      Alert.alert('Error', 'Network error');
    } finally { setLoading(false); }
  };

  const handleEditListing = (item) => {
    setEditingListingId(item.id);
    setFormData({
      fishType: item.fish_type || '',
      quantity: item.quantity_kg ? item.quantity_kg.toString() : '',
      gradeIndex: GRADES.findIndex(g => g.abbr === item.quality_grade) >= 0 ? GRADES.findIndex(g => g.abbr === item.quality_grade) : 1,
      zone: item.catch_zone || user?.zone || '',
      pricePerKg: item.unit_price ? item.unit_price.toString() : '',
      listingType: item.listing_type || 'fixed',
      minOrderQty: item.min_order_kg ? item.min_order_kg.toString() : '5',
      deliveryMethod: item.delivery_method || 'pickup',
      pickupLocation: item.pickup_location || '',
      availableFrom: item.available_from || 'now',
      expiresIn: item.expires_in ? item.expires_in.toString() : '24',
      showMobileBuyers: true,
      certifiedQuality: false,
      fishImage: item.image_url || null,
    });
    setListingStep(1);
  };

  const renderStep = () => {
    const progressPercentage = (listingStep / 5) * 100;
    const stepHeaders = ['Fish Details', 'Pricing', 'Delivery', 'Review', 'Published'];

    if (listingStep === 5) {
      const totalValue = formData.quantity && formData.pricePerKg ? (parseInt(formData.quantity, 10) || 0) * (parseInt(formData.pricePerKg, 10) || 0) : 0;
      return (
        <ScrollView style={tabs.scroll} showsVerticalScrollIndicator={false}>
          <View style={tabs.stepHeader}>
            <TouchableOpacity style={tabs.backButton} onPress={() => setListingStep(0)}>
              <Text style={tabs.backButtonText}>←</Text>
            </TouchableOpacity>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={tabs.stepTitle}>List your catch</Text>
              <Text style={tabs.stepSubtitle}>Published!</Text>
            </View>
            <View style={{ width: 36 }} />
          </View>

          <View style={{ alignItems: 'center', marginTop: 20 }}>
            <View style={tabs.publishedIconCircle}>
              <Text style={tabs.publishedIcon}>✓</Text>
            </View>
            <Text style={tabs.publishedTitle}>Listing published!</Text>
            <Text style={tabs.publishedSubtitle}>
              Your {formData.quantity || '0'}kg {formData.fishType || 'catch'} is now live on the marketplace.
            </Text>
          </View>

          <View style={tabs.publishedStatsRow}>
            <View style={tabs.publishedStatItem}>
              <Text style={tabs.publishedStatValue}>{formData.quantity || '0'} kg</Text>
              <Text style={tabs.publishedStatLabel}>LISTED</Text>
            </View>
            <View style={tabs.publishedStatItem}>
              <Text style={tabs.publishedStatValue}>Rs {formData.pricePerKg || '0'}</Text>
              <Text style={tabs.publishedStatLabel}>PER KG</Text>
            </View>
            <View style={tabs.publishedStatItem}>
              <Text style={tabs.publishedStatValue}>{formData.expiresIn || '24'}h</Text>
              <Text style={tabs.publishedStatLabel}>ACTIVE FOR</Text>
            </View>
          </View>

          <View style={tabs.publishedNoteCard}>
            <Text style={tabs.publishedNoteText}>🔔 You’ll get a push notification when a buyer places an order or bid</Text>
          </View>

          <TouchableOpacity
            style={tabs.listAnotherBtn}
            onPress={() => {
              setListingStep(0);
              setFormData({
                fishType: '', quantity: '', gradeIndex: 1, zone: user?.zone || '', pricePerKg: '',
                listingType: 'fixed', minOrderQty: '5', deliveryMethod: 'pickup', pickupLocation: '',
                availableFrom: 'now', expiresIn: '24', showMobileBuyers: true, certifiedQuality: false,
              });
            }}
          >
            <Text style={tabs.listAnotherBtnText}>List Another Catch</Text>
          </TouchableOpacity>
        </ScrollView>
      );
    }

    // Main Menu
    if (listingStep === 0) {
      return (
        <ScrollView style={tabs.scroll} showsVerticalScrollIndicator={false}>
          <View style={tabs.marketTopRow}>
            <View style={tabs.marketHeaderBlock}>
              <Text style={tabs.marketTitle}>Marketplace</Text>
              <Text style={tabs.marketSubtitle}>List your catch and manage live deals in one place.</Text>
            </View>
            <TouchableOpacity
              style={tabs.marketActionBtn}
              onPress={() => {
                setListingStep(1);
                setFormData({
                  fishType: '', quantity: '', gradeIndex: 1, zone: user?.zone || '', pricePerKg: '',
                  listingType: 'fixed', minOrderQty: '5', deliveryMethod: 'pickup', pickupLocation: '',
                  availableFrom: 'now', expiresIn: '24', showMobileBuyers: true, certifiedQuality: false,
                });
              }}
            >
              <Text style={tabs.marketActionBtnText}>List Your Catch</Text>
            </TouchableOpacity>
          </View>

          <View style={tabs.marketSummaryRow}>
            <TouchableOpacity
              style={[tabs.marketSummaryCard, viewMode === 'all' ? tabs.marketSummaryCardActive : null]}
              onPress={() => setViewMode('all')}
            >
              <Text style={tabs.marketSummaryLabel}>Live listings</Text>
              <Text style={tabs.marketSummaryValue}>{allCount}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[tabs.marketSummaryCard, viewMode === 'mine' ? tabs.marketSummaryCardActive : null, { marginLeft: 12 }]}
              onPress={() => {
                if (user?.id) setViewMode('mine');
              }}
              disabled={!user?.id}
            >
              <Text style={tabs.marketSummaryLabel}>My listings</Text>
              <Text style={tabs.marketSummaryValue}>{myCount}</Text>
            </TouchableOpacity>
          </View>

          <View style={tabs.searchCard}>
            <View style={tabs.searchRow}>
              <Text style={tabs.searchIcon}>🔍</Text>
                <TextInput
                  style={tabs.searchInput}
                  placeholder="Search fish, seller, zone..."
                  placeholderTextColor="#9aa8b4"
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                />
              {/* settings button removed per request */}
            </View>

            <View style={tabs.searchChipsRow}>
              {['Default', 'Price ↑', 'Price ↓', 'Freshest'].map((c) => (
                <TouchableOpacity 
                  key={c} 
                  style={c === sortOption ? tabs.sortChipActive : tabs.sortChip}
                  onPress={() => setSortOption(c)}
                >
                  <Text style={c === sortOption ? tabs.sortChipTextActive : tabs.sortChipText}>{c}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Filter chips removed per design */}

          {/* header rendered with filtered count below */}

          {(() => {
            const query = (searchQuery || '').toLowerCase().trim();
            let filteredListings = query
              ? listings.filter((item) => ((item.fish_type || '') + ' ' + (item.catch_zone || '')).toLowerCase().includes(query))
              : listings;

            // Apply sorting based on sortOption
            if (sortOption === 'Price ↑') {
              filteredListings = [...filteredListings].sort((a, b) => parseFloat(a.unit_price) - parseFloat(b.unit_price));
            } else if (sortOption === 'Price ↓') {
              filteredListings = [...filteredListings].sort((a, b) => parseFloat(b.unit_price) - parseFloat(a.unit_price));
            } else if (sortOption === 'Freshest') {
              filteredListings = [...filteredListings].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
            }

            // update header count by replacing placeholder text node
            // (we render the count here instead of earlier to keep logic local)
            const header = (
              <View style={tabs.activeListingsHeader}>
                <Text style={[tabs.sectionTitle, { marginTop: 0, marginBottom: 0 }]}>Active listings</Text>
                <Text style={tabs.activeListingsCount}>{filteredListings.length} results</Text>
              </View>
            );

            if (filteredListings.length === 0) {
              return (
                <>
                  {header}
                  <View style={tabs.emptyStateCard}>
                    <Text style={tabs.emptyStateIcon}>🐟</Text>
                    <Text style={tabs.emptyStateTitle}>No active listings yet</Text>
                    <Text style={tabs.emptyStateText}>Start your first listing to get buyer interest right away.</Text>
                  </View>
                </>
              );
            }

            return (
              <>
                {header}
                {filteredListings.map((item) => (
              <View key={item.id} style={[tabs.modernListingCard, { position: 'relative' }]}>
                {/* Fish Image */}
                <View style={tabs.listingImageContainer}>
                  {item.image_url ? (
                    <Image 
                      source={{ uri: `${API_URL}${item.image_url}` }} 
                      style={tabs.cardImage}
                    />
                  ) : (
                    <View style={tabs.imagePlaceholder}>
                      <Text style={tabs.imagePlaceholderIcon}>🐟</Text>
                    </View>
                  )}
                </View>

                {/* Listing Content */}
                <View style={tabs.listingContentContainer}>
                  <View style={[tabs.listingTopRow, { flexDirection: 'row', alignItems: 'center' }]}>
                    <View style={{ flex: 1, paddingRight: 8 }}>
                      <Text style={tabs.listingFishName}>{item.fish_type}</Text>
                      <Text style={tabs.listingLocation}>📍 {item.catch_zone}</Text>
                      <Text style={tabs.listingSeller}>
                        Seller: {
                          item.fisherman_name
                            ? (user && item.fisherman_name === user.name ? 'You' : item.fisherman_name)
                            : (viewMode === 'mine' && user?.name ? 'You' : 'Unknown')
                        }
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={tabs.listingPrice}>LKR {item.unit_price}</Text>
                    </View>
                  </View>

                  <View style={tabs.listingMetaRow}>
                    <View style={tabs.metaBadge}>
                      <Text style={tabs.metaBadgeText}>Grade {item.quality_grade}</Text>
                    </View>
                    <View style={tabs.metaBadge}>
                      <Text style={tabs.metaBadgeText}>✓ Fresh now</Text>
                    </View>
                    {item.listing_type === 'fixed' && (
                      <View style={tabs.metaBadgePrimary}>
                        <Text style={tabs.metaBadgePrimaryText}>Fixed price</Text>
                      </View>
                    )}
                  </View>

                  <View style={tabs.listingFooterRow}>
                    <Text style={tabs.listingWeight}>⚖️ {item.quantity_kg} kg</Text>
                    <TouchableOpacity 
                      style={tabs.orderNowBtn}
                      onPress={() => {
                        const phoneNumber = item.phone_number || item.fisherman_mobile || null;
                        if (phoneNumber) {
                          Linking.openURL(`tel:${phoneNumber}`).catch(err => {
                            Alert.alert('Error', 'Could not open phone dialer');
                          });
                        } else {
                          Alert.alert('Contact info', 'Phone number not available for this seller');
                        }
                      }}
                    >
                      <Text style={tabs.orderNowBtnText}>📞 {(item.phone_number || item.fisherman_mobile) ? (item.phone_number || item.fisherman_mobile) : 'Call'}</Text>
                    </TouchableOpacity>
                  </View>

                  {/* Action circle + menu for my listings */}
                  {viewMode === 'mine' && (
                    <>
                      <TouchableOpacity
                        style={tabs.actionCircle}
                        onPress={() => setOpenActionId(openActionId === item.id ? null : item.id)}
                      >
                        <Text style={{ fontSize: 18 }}>⚙️</Text>
                      </TouchableOpacity>

                      {openActionId === item.id && (
                        <View style={tabs.actionMenu}>
                          <TouchableOpacity style={tabs.actionMenuItem} onPress={() => { setOpenActionId(null); handleEditListing(item); }}>
                            <Text style={tabs.actionMenuText}>Edit</Text>
                          </TouchableOpacity>
                          <TouchableOpacity style={[tabs.actionMenuItem, { marginTop: 8 }]} onPress={() => { setOpenActionId(null); handleStopShowing(item.id); }}>
                            <Text style={tabs.actionMenuText}>Stop showing</Text>
                          </TouchableOpacity>
                        </View>
                      )}
                    </>
                  )}
                </View>
              </View>
                ))}
              </>
            );
          })()}

          <View style={{ height: 30 }} />
        </ScrollView>
      );
    }

    // Step 1: Fish Details
    if (listingStep === 1) {
      return (
        <ScrollView style={tabs.scroll} showsVerticalScrollIndicator={false}>
          <View style={tabs.stepHeader}>
            <TouchableOpacity onPress={() => setListingStep(0)} style={tabs.backButton}>
              <Text style={tabs.backButtonText}>←</Text>
            </TouchableOpacity>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={tabs.stepTitle}>List your catch</Text>
              <Text style={tabs.stepSubtitle}>Step 1 of 4</Text>
            </View>
            <TouchableOpacity style={tabs.saveDraftButton}>
              <Text style={tabs.saveDraftText}>Save draft</Text>
            </TouchableOpacity>
          </View>

          <View style={tabs.stepNavRow}>
            {['Fish', 'Pricing', 'Delivery', 'Review'].map((label, idx) => {
              const stepIndex = 0;
              const completed = idx < stepIndex;
              const active = idx === stepIndex;
              return (
                <View key={label} style={tabs.stepNavItem}>
                  <View style={[tabs.stepCircle, completed && tabs.stepCircleComplete, active && tabs.stepCircleActive]}>
                    <Text style={[tabs.stepNumber, (completed || active) && tabs.stepNumberActive]}>{idx + 1}</Text>
                  </View>
                  <Text style={[tabs.stepLabel, completed && tabs.stepLabelComplete, active && tabs.stepLabelActive]}>{label}</Text>
                </View>
              );
            })}
          </View>

          <Text style={tabs.sectionHeader}>What did you catch?</Text>
          <Text style={tabs.sectionSubtext}>Select your fish type and fill in the catch details</Text>

          <Text style={tabs.fieldLabel}>Fish type</Text>
          <TouchableOpacity style={tabs.photoCard} onPress={pickFishImage} activeOpacity={0.8}>
            <View style={tabs.photoPlaceholder}>
              {formData.fishImage ? (
                <Image source={{ uri: formData.fishImage }} style={tabs.photoPreview} />
              ) : (
                <Text style={tabs.photoPlus}>+</Text>
              )}
            </View>
            <View style={{ flex: 1, marginLeft: 14 }}>
              <Text style={tabs.photoTitle}>Fish Photo</Text>
              <Text style={tabs.photoSubtitle}>Upload or take a photo of your catch</Text>
            </View>
          </TouchableOpacity>

          <View style={tabs.inputCard}>
            <Text style={tabs.inputCardLabel}>Fish Name</Text>
            <View style={tabs.textInputRow}>
              <Text style={tabs.inputIcon}>📷</Text>
              <TextInput
                style={tabs.textInput}
                placeholder="e.g., Yellow Fin Tuna"
                placeholderTextColor="#9aa8b4"
                value={formData.fishType}
                onChangeText={(text) => setFormData({ ...formData, fishType: text })}
              />
            </View>
          </View>

          <Text style={tabs.fieldLabel}>Weight (kg)</Text>
          <View style={tabs.quantityRow}>
            <TouchableOpacity
              style={tabs.quantityButton}
              onPress={() => {
                const value = parseInt(formData.quantity || '0', 10) - 1;
                setFormData({ ...formData, quantity: value > 0 ? value.toString() : '0' });
              }}
            >
              <Text style={tabs.quantityButtonText}>−</Text>
            </TouchableOpacity>
            <View style={tabs.quantityDisplay}>
              <Text style={tabs.quantityValue}>{formData.quantity || '0'}</Text>
              <Text style={tabs.quantityUnit}>kg</Text>
            </View>
            <TouchableOpacity
              style={tabs.quantityButton}
              onPress={() => {
                const value = parseInt(formData.quantity || '0', 10) + 1;
                setFormData({ ...formData, quantity: value.toString() });
              }}
            >
              <Text style={tabs.quantityButtonText}>+</Text>
            </TouchableOpacity>
          </View>
          <View style={tabs.quickButtonsRow}>
            {QUICK_WEIGHTS.map((w) => (
              <TouchableOpacity
                key={w}
                style={[
                  tabs.quickButton,
                  formData.quantity === w.toString() && tabs.quickButtonActive,
                ]}
                onPress={() => setFormData({ ...formData, quantity: w.toString() })}
              >
                <Text style={[tabs.quickButtonText, formData.quantity === w.toString() && { color: '#fff' }]}>{w} kg</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={tabs.fieldLabel}>Quality Grade</Text>
          {GRADES.map((g, idx) => (
            <TouchableOpacity
              key={idx}
              style={[
                tabs.qualityCard,
                formData.gradeIndex === idx && tabs.qualityCardSelected,
                idx === 0 && { borderColor: '#1a7fc4' },
              ]}
              onPress={() => setFormData({ ...formData, gradeIndex: idx })}
            >
              <View style={{ flex: 1 }}>
                <Text style={tabs.qualityCardTitle}>{g.label}</Text>
                <Text style={tabs.qualityCardText}>
                  {idx === 0 ? 'Premium · just caught, iced' : idx === 1 ? 'Good · caught today' : 'Standard · 12–24h old'}
                </Text>
              </View>
              <View style={[tabs.radioOuter, formData.gradeIndex === idx && tabs.radioSelected]}>
                {formData.gradeIndex === idx && <View style={tabs.radioInner} />}
              </View>
            </TouchableOpacity>
          ))}

          <Text style={tabs.fieldLabel}>Catch Zone</Text>
          <TouchableOpacity style={tabs.dropdownInput} onPress={() => setZoneModalVisible(true)}>
            <Text style={tabs.dropdownText}>{zonesLoading ? 'Loading zones…' : `📍 ${formData.zone || 'Select zone'}`}</Text>
            <Text style={tabs.dropdownArrow}>⌄</Text>
          </TouchableOpacity>

          <Modal transparent visible={zoneModalVisible} animationType="fade">
            <View style={tabs.modalOverlay}>
              <View style={tabs.modalCard}>
                <Text style={tabs.modalTitle}>Select zone</Text>
                <ScrollView style={{ maxHeight: 280 }}>
                  {zones.length === 0 ? (
                    <Text style={tabs.modalEmpty}>No zones available</Text>
                  ) : (
                    zones.map((zone) => (
                      <TouchableOpacity
                        key={zone.id}
                        style={tabs.zoneItem}
                        onPress={() => {
                          setFormData({ ...formData, zone: zone.name });
                          setZoneModalVisible(false);
                        }}
                      >
                        <Text style={tabs.zoneItemText}>{zone.name}</Text>
                        <Text style={tabs.zoneItemRegion}>{zone.region}</Text>
                      </TouchableOpacity>
                    ))
                  )}
                </ScrollView>
                <TouchableOpacity style={tabs.modalCloseBtn} onPress={() => setZoneModalVisible(false)}>
                  <Text style={tabs.modalCloseText}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </View>
          </Modal>

          <TouchableOpacity
            style={[tabs.addBtn, { marginTop: 24 }]}
            onPress={() => formData.fishType && formData.quantity ? setListingStep(2) : Alert.alert('Error', 'Fill in the fields')}
          >
            <Text style={tabs.addBtnText}>Continue to Pricing →</Text>
          </TouchableOpacity>
          <View style={{ height: 30 }} />
        </ScrollView>
      );
    }

    // Step 2: Pricing
    if (listingStep === 2) {
      const totalValue = formData.quantity && formData.pricePerKg ? (parseInt(formData.quantity, 10) || 0) * (parseInt(formData.pricePerKg, 10) || 0) : 0;
      return (
        <ScrollView style={tabs.scroll} showsVerticalScrollIndicator={false}>
          <View style={tabs.stepHeader}>
            <TouchableOpacity style={tabs.backButton} onPress={() => setListingStep(1)}>
              <Text style={tabs.backButtonText}>←</Text>
            </TouchableOpacity>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={tabs.stepTitle}>List your catch</Text>
              <Text style={tabs.stepSubtitle}>Step 2 of 4</Text>
            </View>
            <TouchableOpacity style={tabs.saveDraftButton}>
              <Text style={tabs.saveDraftText}>Save draft</Text>
            </TouchableOpacity>
          </View>

          <View style={tabs.stepNavRow}>
            {['Fish', 'Pricing', 'Delivery', 'Review'].map((label, idx) => {
              const stepIndex = 1;
              const completed = idx < stepIndex;
              const active = idx === stepIndex;
              return (
                <View key={label} style={tabs.stepNavItem}>
                  <View style={[tabs.stepCircle, completed && tabs.stepCircleComplete, active && tabs.stepCircleActive]}>
                    <Text style={[tabs.stepNumber, (completed || active) && tabs.stepNumberActive]}>{idx + 1}</Text>
                  </View>
                  <Text style={[tabs.stepLabel, completed && tabs.stepLabelComplete, active && tabs.stepLabelActive]}>{label}</Text>
                </View>
              );
            })}
          </View>

          <Text style={tabs.sectionHeader}>Set your price</Text>
          <Text style={tabs.sectionSubtext}>Choose how you want to sell your catch</Text>

          <View style={tabs.suggestionCard}>
            <View style={{ flex: 1 }}>
              <Text style={tabs.suggestionTitle}>AI price suggestion</Text>
              <Text style={tabs.suggestionText}>Market rate for {formData.fishType || 'Yellow Fin Tuna'} is Rs 850/kg today</Text>
            </View>
            <TouchableOpacity
              style={tabs.suggestionActionBtn}
              onPress={() => setFormData({ ...formData, pricePerKg: '850' })}
            >
              <Text style={tabs.suggestionActionText}>Use</Text>
            </TouchableOpacity>
          </View>

          <Text style={[tabs.fieldLabel, { marginTop: 12 }]}>Listing type</Text>
          <View style={tabs.optionRow}>
            {[
              { icon: '🏷️', title: 'Fixed price', subtitle: 'Set a price per kg', value: 'fixed' },
              { icon: '⚡', title: 'Auction', subtitle: 'Let buyers bid', value: 'auction' },
            ].map((opt) => (
              <TouchableOpacity
                key={opt.value}
                style={[
                  tabs.optionBox,
                  formData.listingType === opt.value && tabs.optionBoxActive,
                ]}
                onPress={() => setFormData({ ...formData, listingType: opt.value })}
              >
                <Text style={tabs.optionIcon}>{opt.icon}</Text>
                <Text style={tabs.optionTitle}>{opt.title}</Text>
                <Text style={tabs.optionSubtitle}>{opt.subtitle}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={tabs.priceBlock}>
            <Text style={tabs.priceBlockLabel}>Price per kg (Rs)</Text>
            <View style={tabs.priceInputRow}>
              <Text style={tabs.priceCurrency}>Rs</Text>
              <TextInput
                style={tabs.priceInput}
                placeholder="850"
                placeholderTextColor="#9aa8b4"
                value={formData.pricePerKg}
                onChangeText={(text) => setFormData({ ...formData, pricePerKg: text })}
                keyboardType="decimal-pad"
              />
              <Text style={tabs.priceUnit}>/ kg</Text>
            </View>
          </View>

          <View style={tabs.quickButtonsRow}>
            {QUICK_PRICES.map((p) => (
              <TouchableOpacity
                key={p}
                style={[
                  tabs.priceChip,
                  formData.pricePerKg === p.toString() && tabs.priceChipActive,
                ]}
                onPress={() => setFormData({ ...formData, pricePerKg: p.toString() })}
              >
                <Text style={[tabs.priceChipText, formData.pricePerKg === p.toString() && { color: '#fff' }]}>{p}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={tabs.estimateCard}>
            <Text style={tabs.estimateLabel}>Estimated total</Text>
            <Text style={tabs.estimateValue}>Rs {totalValue.toLocaleString()}</Text>
            <Text style={tabs.estimateMeta}>For {formData.quantity || '0'} kg at Rs {formData.pricePerKg || '0'}/kg</Text>
          </View>

          <Text style={[tabs.fieldLabel, { marginTop: 20 }]}>Minimum order (kg)</Text>
          <View style={tabs.quantityRow}> 
            <TouchableOpacity
              style={tabs.numberControlBtn}
              onPress={() => {
                const value = parseInt(formData.minOrderQty || '0', 10) - 1;
                setFormData({ ...formData, minOrderQty: value > 0 ? value.toString() : '1' });
              }}
            >
              <Text style={tabs.numberControlText}>−</Text>
            </TouchableOpacity>
            <View style={tabs.quantityDisplay}>
              <Text style={tabs.quantityValue}>{formData.minOrderQty || '5'}</Text>
              <Text style={tabs.quantityUnit}>kg</Text>
            </View>
            <TouchableOpacity
              style={tabs.numberControlBtn}
              onPress={() => {
                const value = parseInt(formData.minOrderQty || '0', 10) + 1;
                setFormData({ ...formData, minOrderQty: value.toString() });
              }}
            >
              <Text style={tabs.numberControlText}>+</Text>
            </TouchableOpacity>
          </View>

          <View style={{ flexDirection: 'row', gap: 10, marginTop: 30 }}>
            <TouchableOpacity
              style={[tabs.addBtn, { flex: 1, backgroundColor: '#eef5ff' }]}
              onPress={() => setListingStep(1)}
            >
              <Text style={[tabs.addBtnText, { color: '#1a7fc4' }]}>← Back</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[tabs.addBtn, { flex: 1 }]}
              onPress={() => formData.pricePerKg ? setListingStep(3) : Alert.alert('Error', 'Enter price')}
            >
              <Text style={tabs.addBtnText}>Delivery →</Text>
            </TouchableOpacity>
          </View>
          <View style={{ height: 30 }} />
        </ScrollView>
      );
    }

    // Step 3: Delivery
    if (listingStep === 3) {
      return (
        <ScrollView style={tabs.scroll} showsVerticalScrollIndicator={false}>
          <View style={tabs.stepHeader}>
            <TouchableOpacity style={tabs.backButton} onPress={() => setListingStep(2)}>
              <Text style={tabs.backButtonText}>←</Text>
            </TouchableOpacity>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={tabs.stepTitle}>List your catch</Text>
              <Text style={tabs.stepSubtitle}>Step 3 of 4</Text>
            </View>
            <TouchableOpacity style={tabs.saveDraftButton}>
              <Text style={tabs.saveDraftText}>Save draft</Text>
            </TouchableOpacity>
          </View>

          <View style={tabs.stepNavRow}>
            {['Fish', 'Pricing', 'Delivery', 'Review'].map((label, idx) => {
              const stepIndex = 2;
              const completed = idx < stepIndex;
              const active = idx === stepIndex;
              return (
                <View key={label} style={tabs.stepNavItem}>
                  <View style={[tabs.stepCircle, completed && tabs.stepCircleComplete, active && tabs.stepCircleActive]}>
                    <Text style={[tabs.stepNumber, (completed || active) && tabs.stepNumberActive]}>{idx + 1}</Text>
                  </View>
                  <Text style={[tabs.stepLabel, completed && tabs.stepLabelComplete, active && tabs.stepLabelActive]}>{label}</Text>
                </View>
              );
            })}
          </View>

          <Text style={tabs.sectionHeader}>Delivery & availability</Text>
          <Text style={tabs.sectionSubtext}>How will the buyer receive their order?</Text>

          {[
            { label: 'Pickup only', description: 'Buyer collects from your location', value: 'pickup' },
            { label: 'I can deliver', description: 'You drop off to the buyer', value: 'deliver' },
            { label: 'Both options', description: 'Flexible — buyer chooses', value: 'both' },
          ].map((option) => {
            const isSelected = formData.deliveryMethod === option.value;
            return (
              <TouchableOpacity
                key={option.value}
                style={[tabs.deliveryCard, isSelected && tabs.deliveryCardActive]}
                onPress={() => setFormData({ ...formData, deliveryMethod: option.value })}
              >
                <View>
                  <Text style={tabs.deliveryTitle}>{option.label}</Text>
                  <Text style={tabs.deliveryDescription}>{option.description}</Text>
                </View>
                <View style={[tabs.radioOuter, isSelected && tabs.radioSelected]}>
                  {isSelected && <View style={tabs.radioInner} />}
                </View>
              </TouchableOpacity>
            );
          })}

          <View style={tabs.locationCard}>
            <Text style={tabs.locationLabel}>Pickup location</Text>
            <TextInput
              style={[tabs.input, { marginBottom: 0, backgroundColor: '#f7fbff' }]}
              placeholder="Negombo Harbour, Jetty 4"
              placeholderTextColor="#9aa8b4"
              value={formData.pickupLocation}
              onChangeText={(text) => setFormData({ ...formData, pickupLocation: text })}
            />
          </View>

          <Text style={[tabs.fieldLabel, { marginTop: 18 }]}>Available from</Text>
          <View style={tabs.chipRow}>
            {['Now', 'In 1h', 'In 2h', 'Tomorrow AM'].map((opt) => {
              const selected = formData.availableFrom === opt.toLowerCase().replace(/\s+/g, '');
              return (
                <TouchableOpacity
                  key={opt}
                  style={[tabs.tagChip, selected && tabs.tagChipActive]}
                  onPress={() => setFormData({ ...formData, availableFrom: opt.toLowerCase().replace(/\s+/g, '') })}
                >
                  <Text style={[tabs.tagChipText, selected && { color: '#fff' }]}>{opt}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={[tabs.fieldLabel, { marginTop: 16 }]}>Expires in</Text>
          <View style={tabs.chipRow}>
            {['6h', '12h', '24h', '48h'].map((opt) => {
              const selected = formData.expiresIn === opt.replace('h', '');
              return (
                <TouchableOpacity
                  key={opt}
                  style={[tabs.tagChip, selected && tabs.tagChipActive]}
                  onPress={() => setFormData({ ...formData, expiresIn: opt.replace('h', '') })}
                >
                  <Text style={[tabs.tagChipText, selected && { color: '#fff' }]}>{opt}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={[tabs.settingsRow, { marginTop: 20 }]}> 
            <View style={tabs.settingsTextBlock}>
              <Text style={tabs.settingsLabel}>Show mobile to buyers</Text>
              <Text style={tabs.settingsSubtext}>Buyers can call directly</Text>
            </View>
            <Switch
              value={formData.showMobileBuyers}
              onValueChange={(value) => setFormData({ ...formData, showMobileBuyers: value })}
              thumbColor={formData.showMobileBuyers ? '#fff' : '#f4f3f4'}
              trackColor={{ false: '#d7e7fe', true: '#1a7fc4' }}
            />
          </View>

          <View style={tabs.settingsRow}>
            <View style={tabs.settingsTextBlock}>
              <Text style={tabs.settingsLabel}>Certified quality</Text>
              <Text style={tabs.settingsSubtext}>Display verified badge</Text>
            </View>
            <Switch
              value={formData.certifiedQuality}
              onValueChange={(value) => setFormData({ ...formData, certifiedQuality: value })}
              thumbColor={formData.certifiedQuality ? '#fff' : '#f4f3f4'}
              trackColor={{ false: '#d7e7fe', true: '#1a7fc4' }}
            />
          </View>

          <View style={{ flexDirection: 'row', gap: 10, marginTop: 30 }}>
            <TouchableOpacity
              style={[tabs.addBtn, { flex: 1, backgroundColor: '#eef5ff' }]}
              onPress={() => setListingStep(2)}
            >
              <Text style={[tabs.addBtnText, { color: '#1a7fc4' }]}>← Back</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[tabs.addBtn, { flex: 1 }]}
              onPress={() => setListingStep(4)}
            >
              <Text style={tabs.addBtnText}>Review listing →</Text>
            </TouchableOpacity>
          </View>
          <View style={{ height: 30 }} />
        </ScrollView>
      );
    }

    // Step 4: Review
    if (listingStep === 4) {
      const totalValue = formData.quantity && formData.pricePerKg ? (parseInt(formData.quantity, 10) || 0) * (parseInt(formData.pricePerKg, 10) || 0) : 0;
      const gradeLabel = GRADES[formData.gradeIndex]?.label || 'Grade A';
      const deliveryLabel = formData.deliveryMethod === 'pickup' ? 'Pickup only' : formData.deliveryMethod === 'deliver' ? 'I can deliver' : 'Both options';
      return (
        <ScrollView style={tabs.scroll} showsVerticalScrollIndicator={false}>
          <View style={tabs.stepHeader}>
            <TouchableOpacity style={tabs.backButton} onPress={() => setListingStep(3)}>
              <Text style={tabs.backButtonText}>←</Text>
            </TouchableOpacity>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={tabs.stepTitle}>List your catch</Text>
              <Text style={tabs.stepSubtitle}>Step 4 of 4</Text>
            </View>
            <TouchableOpacity style={tabs.saveDraftButton}>
              <Text style={tabs.saveDraftText}>Save draft</Text>
            </TouchableOpacity>
          </View>

          <View style={tabs.stepNavRow}>
            {['Fish', 'Pricing', 'Delivery', 'Review'].map((label, idx) => {
              const stepIndex = 3;
              const completed = idx < stepIndex;
              const active = idx === stepIndex;
              return (
                <View key={label} style={tabs.stepNavItem}>
                  <View style={[tabs.stepCircle, completed && tabs.stepCircleComplete, active && tabs.stepCircleActive]}>
                    <Text style={[tabs.stepNumber, (completed || active) && tabs.stepNumberActive]}>{idx + 1}</Text>
                  </View>
                  <Text style={[tabs.stepLabel, completed && tabs.stepLabelComplete, active && tabs.stepLabelActive]}>{label}</Text>
                </View>
              );
            })}
          </View>

          <Text style={tabs.sectionHeader}>Review your listing</Text>
          <Text style={tabs.sectionSubtext}>Everything look good? Publish when ready.</Text>

          <View style={tabs.reviewCard}>
            <View style={tabs.reviewCardHeader}>
              <View style={tabs.reviewIconCircle}>
                <Text style={tabs.reviewIcon}>🐟</Text>
              </View>
              <View style={{ flex: 1, marginLeft: 14 }}>
                <Text style={tabs.reviewFishTitle}>{formData.fishType || 'Yellow Fin Tuna'}</Text>
                <Text style={tabs.reviewMeta}>{user?.name || 'Prabhath Silva'} · {user?.zone || 'Negombo'}</Text>
                <Text style={tabs.reviewRating}>★ 4.8 (142 sales)</Text>
              </View>
              {formData.certifiedQuality && (
                <View style={tabs.certifiedBadge}>
                  <Text style={tabs.certifiedText}>Certified</Text>
                </View>
              )}
            </View>

            {[
              { label: 'Weight', value: `${formData.quantity || '0'} kg` },
              { label: 'Grade', value: gradeLabel },
              { label: 'Delivery', value: deliveryLabel },
              { label: 'Location', value: formData.zone || 'Not specified' },
              { label: 'Available', value: formData.availableFrom === 'now' ? 'Now' : formData.availableFrom },
              { label: 'Expires', value: `${formData.expiresIn || '24'}h` },
              { label: 'Total value', value: `Rs ${totalValue.toLocaleString()}` },
            ].map((item, idx) => (
              <View key={idx} style={tabs.reviewItemRow}>
                <Text style={tabs.reviewItemLabel}>{item.label}</Text>
                <Text style={tabs.reviewItemValue}>{item.value}</Text>
              </View>
            ))}
          </View>

          <View style={tabs.featureCard}>
            <Text style={tabs.featureCardTitle}>Fixed Price Listing</Text>
            <Text style={tabs.featureCardSubtitle}>Rs {formData.pricePerKg || '0'}/kg · Min order: {formData.minOrderQty || '5'} kg</Text>
          </View>

          <View style={{ flexDirection: 'row', gap: 10, marginTop: 20 }}>
            <TouchableOpacity
              style={[tabs.addBtn, { flex: 1, backgroundColor: '#eef5ff' }]}
              onPress={() => setListingStep(3)}
            >
              <Text style={[tabs.addBtnText, { color: '#1a7fc4' }]}>← Edit</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[tabs.addBtn, { flex: 1 }]}
              disabled={loading}
              onPress={handleListingSubmit}
            >
              <Text style={tabs.addBtnText}>{loading ? 'Publishing...' : 'Publish Listing'}</Text>
            </TouchableOpacity>
          </View>

          <View style={{ height: 30 }} />
        </ScrollView>
      );
    }
  };

  return renderStep();
};

// ── OPS TAB ───────────────────────────────────────────────────────────────────
const OpsTab = ({ user }) => {
  console.log('🔄 OpsTab component rendered with user:', user);
  const [opsSubTab, setOpsSubTab] = useState('summary');
  const [summary, setSummary] = useState(null);
  const [expensesBreakdown, setExpensesBreakdown] = useState([]);
  const [standaloneExpenses, setStandaloneExpenses] = useState([]);
  const [orders, setOrders] = useState([]);
  const [trips, setTrips] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showAddExpenseModal, setShowAddExpenseModal] = useState(false);
  const [expenseCategory, setExpenseCategory] = useState('fuel');
  const [expenseAmount, setExpenseAmount] = useState('');
  const [expenseNote, setExpenseNote] = useState('');
  const [selectedTripForExpense, setSelectedTripForExpense] = useState(null);
  const [expandedTripId, setExpandedTripId] = useState(null);
  const [tripExpenses, setTripExpenses] = useState({});
  const [costItems, setCostItems] = useState([]);
  const [expenseModalDate, setExpenseModalDate] = useState(new Date());
  const [expenseTripName, setExpenseTripName] = useState('');
  const [showExpenseDatePicker, setShowExpenseDatePicker] = useState(false);
  const [showRevenueDatePicker, setShowRevenueDatePicker] = useState(false);
  const [showAddRevenueModal, setShowAddRevenueModal] = useState(false);
  const [revenueModalDate, setRevenueModalDate] = useState(new Date());
  const [revenueAmount, setRevenueAmount] = useState('');
  const [revenueNote, setRevenueNote] = useState('');
  const [revenueTripName, setRevenueTripName] = useState('');
  const [showViewRevenuesModal, setShowViewRevenuesModal] = useState(false);
  const [userRevenues, setUserRevenues] = useState([]);
  const [loadingRevenues, setLoadingRevenues] = useState(false);
  
  // Date range state
  const [startDate, setStartDate] = useState(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [endDate, setEndDate] = useState(new Date());
  const [showDatePickerModal, setShowDatePickerModal] = useState(false);
  const [datePickerMode, setDatePickerMode] = useState('start'); // 'start' or 'end'
  const [currentMonth, setCurrentMonth] = useState(new Date());

  React.useEffect(() => {
    console.log('📋 OpsTab useEffect triggered', { userId: user?.id, currentMonth });
    if (user?.id) {
      const monthStart = new Date(currentMonth.getFullYear(), currentMonth.getMonth(), 1);
      const monthEnd = new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 0);
      console.log('📅 Setting date range:', { monthStart: monthStart.toISOString().split('T')[0], monthEnd: monthEnd.toISOString().split('T')[0] });
      setStartDate(monthStart);
      setEndDate(monthEnd);
      fetchOperationsData(monthStart, monthEnd);
    } else {
      console.log('⚠️  No user ID found', user);
    }
  }, [user, currentMonth]);

  React.useEffect(() => {
    if (opsSubTab === 'revenue' && user?.id) {
      console.log('📊 Loading revenue data...');
      fetchUserRevenues(user.id, startDate, endDate);
    }
  }, [opsSubTab, user?.id, startDate, endDate]);

  const fetchUserRevenues = async (userId, start = null, end = null) => {
    if (!userId) return;
    setLoadingRevenues(true);
    try {
      let url = `${API_URL}/api/revenue?userId=${userId}`;
      if (start && end) {
        const startStr = start.toISOString().split('T')[0];
        const endStr = end.toISOString().split('T')[0];
        url += `&startDate=${startStr}&endDate=${endStr}`;
      }
      const res = await fetch(url);
      console.log('fetchUserRevenues status:', res.status);
      if (res.ok) {
        const data = await res.json();
        console.log('fetchUserRevenues data:', data);
        setUserRevenues(data.revenues || []);
      } else {
        try { const txt = await res.text(); console.warn('fetchUserRevenues failed response:', txt); } catch(e){}
        setUserRevenues([]);
      }
    } catch (err) {
      console.error('Failed to fetch revenues:', err);
      setUserRevenues([]);
    } finally {
      setLoadingRevenues(false);
    }
  };

  const fetchOperationsData = async (start = startDate, end = endDate) => {
    setLoading(true);
    try {
      // Helper function to format date as YYYY-MM-DD in local timezone
      const formatDateLocal = (date) => {
        const pad = (n) => String(n).padStart(2, '0');
        return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
      };
      const startStr = formatDateLocal(start);
      const endStr = formatDateLocal(end);
      console.log(`📅 Fetching operations data from ${startStr} to ${endStr} for user ${user.id}`);
      const [summaryRes, breakdownRes, ordersRes, tripsRes, expensesRes] = await Promise.all([
        fetch(`${API_URL}/api/operations/summary/${user.id}?startDate=${startStr}&endDate=${endStr}`),
        fetch(`${API_URL}/api/operations/expenses-breakdown/${user.id}?startDate=${startStr}&endDate=${endStr}`),
        fetch(`${API_URL}/api/orders/fisherman/${user.id}?startDate=${startStr}&endDate=${endStr}`),
        fetch(`${API_URL}/api/trips-with-expenses/${user.id}?startDate=${startStr}&endDate=${endStr}`),
        fetch(`${API_URL}/api/expenses?userId=${user.id}&startDate=${startStr}&endDate=${endStr}`),
      ]);

      if (summaryRes.ok) {
        const data = await summaryRes.json();
        console.log('📊 Summary:', data.summary);
        setSummary(data.summary);
      }
      if (breakdownRes.ok) {
        const data = await breakdownRes.json();
        console.log('💔 Breakdown:', data.breakdown);
        setExpensesBreakdown(data.breakdown || []);
      }
      if (ordersRes.ok) {
        const data = await ordersRes.json();
        console.log('📦 Orders:', data.orders);
        setOrders(data.orders || []);
      }
      let fetchedTrips = [];
      if (tripsRes && tripsRes.ok) {
        const data = await tripsRes.json();
        console.log('🚢 Trips fetched:', data.trips);
        fetchedTrips = data.trips || [];
        setTrips(fetchedTrips);
      } else if (tripsRes) {
        console.warn('Trips fetch failed:', await tripsRes.text().catch(() => 'no-text'));
      }

      // Handle expenses response; try query-style first, fallback to path-style if needed
      if (expensesRes && !expensesRes.ok) {
        console.warn('Expenses query-style endpoint failed, attempting path-style');
        try {
          expensesRes = await fetch(`${API_URL}/api/expenses/${user.id}?startDate=${startStr}&endDate=${endStr}`);
        } catch (e) {
          console.error('Fallback expenses fetch failed:', e);
        }
      }

      if (expensesRes && expensesRes.ok) {
        const data = await expensesRes.json();
        console.log('💰 Expenses from DB:', data.expenses);
        
        // Build a map of trips with their expenses grouped by trip_id or trip_name
        if (data.expenses && data.expenses.length > 0) {
          const tripMap = {};
          
          // First, merge existing trips into map with their already-calculated totals
          fetchedTrips.forEach(trip => {
            tripMap[`trip-${trip.id}`] = {
              ...trip,
              expenses: []
            };
          });
          
          // Then add individual expenses for display
          data.expenses.forEach(exp => {
            let tripKey;
            
            // Use trip_id if available, otherwise group by trip_name
            if (exp.trip_id) {
              tripKey = `trip-${exp.trip_id}`;
            } else {
              // Create a unique key for expense groups without trip_id
              tripKey = `name-${exp.trip_name || 'Trip'}`;
            }
            
            if (!tripMap[tripKey]) {
              // Only create new entry if it doesn't exist (for expenses without trip_id)
              tripMap[tripKey] = {
                id: tripKey,
                trip_date: exp.expense_date,
                trip_name: exp.trip_name || 'Trip',
                total_revenue: 0,
                total_expenses: 0,
                profit: 0,
                expenses: []
              };
              
              // Only recalculate totals for newly created entries
              tripMap[tripKey].total_expenses += parseFloat(exp.amount || 0);
              tripMap[tripKey].profit = tripMap[tripKey].total_revenue - tripMap[tripKey].total_expenses;
            }
            
            // Add expense to the expenses array for display
            tripMap[tripKey].expenses.push(exp);
          });
          
          // Convert map to array and sort by date descending
          const mergedTrips = Object.values(tripMap).sort((a, b) => 
            new Date(b.trip_date) - new Date(a.trip_date)
          );
          
          console.log('🔗 Merged trips with expenses:', mergedTrips);
          setTrips(mergedTrips);
        }
      }
    } catch (err) {
      console.error('Failed to fetch operations data:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveRevenue = async () => {
    if (!revenueAmount || isNaN(revenueAmount)) {
      Alert.alert('Invalid', 'Please enter a valid revenue amount');
      return;
    }

    try {
      const res = await fetch(`${API_URL}/api/revenue`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: user.id,
          amount: parseFloat(revenueAmount),
          revenue_date: revenueModalDate.toISOString().split('T')[0],
          trip_name: revenueTripName,
          notes: revenueNote || null,
        }),
      });

      if (res.ok) {
        Alert.alert('Success', 'Revenue added successfully');
        setShowAddRevenueModal(false);
        setRevenueAmount('');
        setRevenueNote('');
        setRevenueTripName('');
        fetchOperationsData(startDate, endDate);
        fetchUserRevenues(user?.id, null, null);
      } else {
        const txt = await res.text();
        console.warn('Save revenue failed:', txt);
        Alert.alert('Error', 'Failed to save revenue');
      }
    } catch (err) {
      console.error('Failed to save revenue:', err);
      Alert.alert('Error', 'Failed to save revenue');
    }
  };

  const fetchTripExpenses = async (tripId) => {
    try {
      console.log(`💸 Fetching expenses for trip ${tripId}`);
      const res = await fetch(`${API_URL}/api/trips/${tripId}/expenses`);
      if (res.ok) {
        const data = await res.json();
        console.log(`✅ Trip ${tripId} expenses:`, data.expenses);
        setTripExpenses(prev => ({ ...prev, [tripId]: data.expenses }));
      } else {
        console.log(`❌ Failed to fetch expenses for trip ${tripId}`);
      }
    } catch (err) {
      console.error('Failed to fetch trip expenses:', err);
    }
  };

  const handleExpandTrip = (tripId) => {
    if (expandedTripId === tripId) {
      setExpandedTripId(null);
    } else {
      setExpandedTripId(tripId);
      // Only fetch if not already cached and trip doesn't already have expenses
      const trip = trips.find(t => t.id === tripId);
      if (!tripExpenses[tripId] && (!trip || !trip.expenses || trip.expenses.length === 0)) {
        fetchTripExpenses(tripId);
      }
    }
  };

  const handleAddCostItem = () => {
    if (!expenseAmount || isNaN(expenseAmount)) {
      Alert.alert('Invalid', 'Please enter a valid amount');
      return;
    }
    
    const newItem = {
      id: Date.now(),
      category: expenseCategory,
      amount: parseFloat(expenseAmount),
      notes: expenseNote,
    };
    
    setCostItems([...costItems, newItem]);
    setExpenseAmount('');
    setExpenseNote('');
    setExpenseCategory('fuel');
  };

  const handleRemoveCostItem = (itemId) => {
    setCostItems(costItems.filter(item => item.id !== itemId));
  };

  const handleSaveAllExpenses = async () => {
    if (!expenseTripName || costItems.length === 0) {
      Alert.alert('Invalid', 'Please enter a trip name and add cost items');
      return;
    }

    try {
      const promises = costItems.map(item =>
        fetch(`${API_URL}/api/expenses`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            user_id: user.id,
            category: item.category,
            amount: item.amount,
            expense_date: expenseModalDate.toISOString().split('T')[0],
            trip_name: expenseTripName,
            notes: item.notes || null,
          }),
        })
      );

      await Promise.all(promises);
      Alert.alert('Success', 'Expenses added successfully');
      setCostItems([]);
      setShowAddExpenseModal(false);
      setExpenseTripName('');
      setExpenseModalDate(new Date());
      setExpenseAmount('');
      setExpenseNote('');
      fetchOperationsData(startDate, endDate);
    } catch (err) {
      Alert.alert('Error', 'Failed to save expenses');
      console.error(err);
    }
  };

  const handleAddExpense = async () => {
    if (!expenseAmount || isNaN(expenseAmount)) {
      Alert.alert('Invalid', 'Please enter a valid amount');
      return;
    }

    try {
      const res = await fetch(`${API_URL}/api/expenses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: user.id,
          category: expenseCategory,
          amount: parseFloat(expenseAmount),
          expense_date: new Date().toISOString().split('T')[0],
          notes: expenseNote || null,
        }),
      });

      if (res.ok) {
        Alert.alert('Success', 'Expense added');
        setExpenseAmount('');
        setExpenseNote('');
        setShowAddExpenseModal(false);
        fetchOperationsData();
      }
    } catch (err) {
      Alert.alert('Error', 'Failed to add expense');
    }
  };

  const categoryColors = {
    fuel: '#ef4444',
    equipment: '#1a7fc4',
    ice_storage: '#06b6d4',
    crew: '#7c3aed',
    repair: '#d97706',
    other: '#6b7280',
  };

  const categoryLabels = {
    fuel: 'Fuel',
    equipment: 'Equipment',
    ice_storage: 'Ice & Storage',
    crew: 'Crew',
    repair: 'Repair',
    other: 'Other',
  };

  const monthLabel = currentMonth.toLocaleString('en-US', { month: 'long', year: 'numeric' });

  const handlePreviousMonth = () => {
    const newMonth = new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1);
    setCurrentMonth(newMonth);
  };

  const handleNextMonth = () => {
    const newMonth = new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1);
    setCurrentMonth(newMonth);
  };

  const SummaryTab = () => {
    const formatDateRange = () => {
      const start = startDate.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
      const end = endDate.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
      return `${start} - ${end}`;
    };

    const handleDateSelect = (date) => {
      if (datePickerMode === 'start') {
        if (date <= endDate) {
          setStartDate(date);
        }
      } else {
        if (date >= startDate) {
          setEndDate(date);
        }
      }
      setShowDatePickerModal(false);
    };

    return (
    <ScrollView style={tabs.scroll} showsVerticalScrollIndicator={false}>
      {loading && !summary ? (
        <Text style={tabs.loadingText}>Loading operations data...</Text>
      ) : (
        <>
          <View style={tabs.summaryHeroCard}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              {/* Date range selector removed per request */}
              <Text style={tabs.profitLabel}>Net profit · Selected Range</Text>
              <Text style={tabs.profitValue}>Rs {summary?.net_profit?.toLocaleString() || 0}</Text>
              <Text style={tabs.profitChange}>▲ {summary?.profit_margin || 0}% margin</Text>
              <View style={tabs.profitStatsRow}>
                <View style={tabs.profitStatBlock}>
                  <Text style={tabs.profitStatLabel}>Revenue</Text>
                  <Text style={tabs.profitStatValue}>Rs {summary?.revenue?.toLocaleString() || 0}</Text>
                </View>
                <View style={tabs.profitStatBlock}>
                  <Text style={tabs.profitStatLabel}>Costs</Text>
                  <Text style={tabs.profitStatValue}>Rs {summary?.expenses?.toLocaleString() || 0}</Text>
                </View>
              </View>
            </View>
            <View style={tabs.profitCircle}>
              <Text style={tabs.profitPercent}>{summary?.profit_margin || 0}%</Text>
              <Text style={tabs.profitPercentLabel}>margin</Text>
            </View>
          </View>

          <View style={tabs.chartCard}>
            <View style={tabs.chartHeaderRow}>
              <Text style={tabs.sectionTitle}>Revenue vs Costs</Text>
              <Text style={tabs.chartSubText}>Last 6 months</Text>
            </View>
            <View style={tabs.chartBars}>
              {summary?.revenue_vs_costs?.months?.map((month, index) => {
                const revenueBar = summary.revenue_vs_costs.revenue[index] || 0;
                const costsBar = summary.revenue_vs_costs.costs[index] || 0;
                const maxValue = Math.max(...summary.revenue_vs_costs.revenue, ...summary.revenue_vs_costs.costs, 1);
                const revenueHeight = Math.max((revenueBar / maxValue) * 100, 12);
                const costsHeight = Math.max((costsBar / maxValue) * 100, 12);
                return (
                  <View key={month} style={tabs.chartColumn}>
                    <View style={tabs.chartGroup}>
                      <View style={[tabs.chartBar, tabs.chartBarRevenue, { height: `${revenueHeight}%` }]} />
                      <View style={[tabs.chartBar, tabs.chartBarCost, { height: `${costsHeight}%` }]} />
                    </View>
                    <Text style={tabs.chartMonth}>{month}</Text>
                  </View>
                );
              })}
            </View>
            <View style={tabs.chartLegendRow}>
              <View style={tabs.chartLegendItem}><View style={[tabs.chartLegendDot, { backgroundColor: '#1a7fc4' }]} /><Text style={tabs.chartLegendLabel}>Revenue</Text></View>
              <View style={tabs.chartLegendItem}><View style={[tabs.chartLegendDot, { backgroundColor: '#ef4444' }]} /><Text style={tabs.chartLegendLabel}>Costs</Text></View>
            </View>
          </View>

          <View style={tabs.expenseBreakdownCard}>
            <View style={tabs.breakdownHeader}>
              <Text style={tabs.sectionTitle}>Expense breakdown</Text>
              <Text style={tabs.breakdownLink}>See all →</Text>
            </View>
            {expensesBreakdown.length > 0 ? (
              expensesBreakdown.map((item, i) => (
                <View key={i} style={tabs.breakdownItem}>
                  <Text style={tabs.breakdownLabel}>{categoryLabels[item.category] || item.category}</Text>
                  <View style={tabs.breakdownProgressTrack}>
                    <View style={[tabs.breakdownProgressFill, { backgroundColor: categoryColors[item.category], width: `${Math.min((item.total / (summary?.expenses || 1)) * 100, 100)}%` }]} />
                  </View>
                  <Text style={tabs.breakdownAmount}>Rs {item.total.toLocaleString()}</Text>
                </View>
              ))
            ) : (
              <Text style={tabs.breakdownEmpty}>No expense data yet</Text>
            )}
          </View>

          <View style={{ height: 30 }} />
        </>
      )}
    </ScrollView>
    );
  };

  const updateOrderStatus = async (orderId, status) => {
    try {
      await fetch(`${API_URL}/api/orders/${orderId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      fetchOperationsData();
    } catch (err) {
      console.error('Failed to update order status:', err);
    }
  };

  const RevenueTab = () => {
    // Calculate total revenue
    const totalRevenue = userRevenues.reduce((sum, r) => sum + parseFloat(r.amount || 0), 0);
    
    return (
      <ScrollView style={tabs.scroll} showsVerticalScrollIndicator={false}>
        <Text style={tabs.sectionTitle}>Revenue Overview</Text>
        
        {/* Revenue Summary Card */}
        <View style={tabs.revenueSummaryCard}>
          <View style={{ flex: 1 }}>
            <Text style={tabs.revenueSummaryLabel}>Total Revenue</Text>
            <Text style={tabs.revenueSummaryValue}>Rs {totalRevenue.toLocaleString()}</Text>
            <Text style={tabs.revenueSummaryMeta}>{userRevenues.length} transactions</Text>
          </View>
          <View style={tabs.revenueCircle}>
            <Text style={tabs.revenueCircleValue}>{userRevenues.length}</Text>
            <Text style={tabs.revenueCircleLabel}>entries</Text>
          </View>
        </View>

        {/* Revenue Breakdown Chart */}
        <View style={tabs.revenueBreakdownCard}>
          <View style={tabs.breakdownHeader}>
            <Text style={tabs.sectionTitle}>Revenue Breakdown</Text>
            <Text style={tabs.breakdownLink}>See all →</Text>
          </View>
          {userRevenues.length > 0 ? (
            <>
              {userRevenues.map((revenue, i) => (
                <View key={i} style={tabs.breakdownItem}>
                  <View style={{ flex: 1 }}>
                    <Text style={tabs.breakdownLabel}>{revenue.trip_name || 'Unnamed Trip'}</Text>
                    {revenue.notes && <Text style={tabs.breakdownNote}>{revenue.notes}</Text>}
                  </View>
                  <Text style={tabs.breakdownAmount}>Rs {parseFloat(revenue.amount).toLocaleString()}</Text>
                </View>
              ))}
            </>
          ) : (
            <Text style={tabs.breakdownEmpty}>No revenue records yet</Text>
          )}
        </View>

        {/* Add/View Revenue Buttons */}
        <View style={{ flexDirection: 'row', gap: 12, marginTop: 20, marginBottom: 20 }}>
          <TouchableOpacity
            style={tabs.addRevenueMainBtn}
            onPress={() => {
              setShowAddRevenueModal(true);
              setRevenueModalDate(new Date());
              setRevenueTripName('');
              setRevenueAmount('');
              setRevenueNote('');
            }}
          >
            <Text style={tabs.addRevenueMainBtnText}>+ Add revenue</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={tabs.viewRevenuesBtn}
            onPress={() => { setShowViewRevenuesModal(true); fetchUserRevenues(user?.id, null, null); }}
          >
            <Text style={tabs.viewRevenuesBtnText}>View revenues</Text>
          </TouchableOpacity>
        </View>
        <View style={{ height: 30 }} />
      </ScrollView>
    );
  };

  const ExpensesTab = () => {
    const totalExpenses = trips.reduce((sum, trip) => sum + parseFloat(trip.total_expenses || 0), 0);
    const formatDate = (dateStr) => {
      const date = new Date(dateStr);
      return date.toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' });
    };

    const getCategoryIcon = (category) => {
      const icons = {
        fuel: '⛽',
        equipment: '🔧',
        ice_storage: '❄️',
        crew: '👥',
        repair: '🔨',
        other: '📦',
      };
      return icons[category] || '📦';
    };

    // Calendar generation
    const getDaysInMonth = (date) => new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
    const getFirstDayOfMonth = (date) => new Date(date.getFullYear(), date.getMonth(), 1).getDay();
    const calendarDays = [];
    const firstDay = getFirstDayOfMonth(currentMonth);
    const daysInMonth = getDaysInMonth(currentMonth);

    for (let i = 0; i < firstDay; i++) {
      calendarDays.push(null);
    }
    for (let i = 1; i <= daysInMonth; i++) {
      calendarDays.push(i);
    }

    const selectedDateHasExpense = (day) => {
      if (!day) return false;
      const dateStr = new Date(currentMonth.getFullYear(), currentMonth.getMonth(), day).toISOString().split('T')[0];
      return trips.some(trip => trip.trip_date.split('T')[0] === dateStr);
    };

    return (
      <ScrollView style={tabs.scroll} showsVerticalScrollIndicator={false}>
        {/* Total Expenses Card - Light Red Background */}
        <View style={tabs.totalExpensesCard}>
          <Text style={tabs.totalExpensesLabel}>TOTAL EXPENSES · {currentMonth.toLocaleString('en-US', { month: 'long', year: 'numeric' }).toUpperCase()}</Text>
          <Text style={tabs.totalExpensesValue}>Rs {(parseFloat(totalExpenses) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</Text>
          <Text style={tabs.totalExpensesPercent}>{summary && summary.revenue > 0 ? ((totalExpenses / summary.revenue) * 100).toFixed(0) : 0}% of revenue · {trips.length} trips</Text>
        </View>

        {/* By Date Section */}
        <Text style={tabs.sectionTitle}>By Date</Text>
        {trips.length > 0 ? (
          trips.map((trip) => (
            <View key={trip.id}>
              {/* Trip Header */}
              <TouchableOpacity
                style={tabs.tripExpenseCard}
                onPress={() => handleExpandTrip(trip.id)}
              >
                <View style={tabs.tripDateBadge}>
                  <Text style={tabs.tripDateDay}>{new Date(trip.trip_date).getDate()}</Text>
                  <Text style={tabs.tripDateMonth}>{new Date(trip.trip_date).toLocaleString('en-US', { month: 'short' })}</Text>
                </View>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={tabs.tripExpenseName}>{trip.trip_name || 'Trip'}</Text>
                  <Text style={tabs.tripExpenseSub}>{(tripExpenses[trip.id] || trip.expenses || []).length} expenses</Text>
                </View>
                <Text style={tabs.tripExpenseAmount}>Rs {(parseFloat(trip.total_expenses) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</Text>
                <Text style={tabs.tripExpandArrow}>{expandedTripId === trip.id ? '▼' : '›'}</Text>
              </TouchableOpacity>

              {/* Expanded Trip Details */}
              {expandedTripId === trip.id && (
                <View style={tabs.tripExpandedContent}>
                  {/* Expense Items */}
                  {(() => {
                    const expenses = tripExpenses[trip.id] || trip.expenses || [];
                    if (expenses && expenses.length > 0) {
                      return expenses.map((expense) => (
                        <View key={expense.id} style={tabs.expenseItemRow}>
                          <View style={tabs.expenseItemLeft}>
                            <Text style={tabs.expenseItemIcon}>{getCategoryIcon(expense.category)}</Text>
                            <View style={{ marginLeft: 10 }}>
                              <Text style={tabs.expenseItemCategory}>{categoryLabels[expense.category]}</Text>
                              {expense.notes && <Text style={tabs.expenseItemNote}>{expense.notes}</Text>}
                            </View>
                          </View>
                          <Text style={tabs.expenseItemAmount}>Rs {(parseFloat(expense.amount) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</Text>
                        </View>
                      ));
                    }
                    return <Text style={tabs.noExpensesText}>No expenses recorded</Text>;
                  })()}

                  {/* Trip Totals */}
                  <View style={tabs.tripTotalsRow}>
                    <View style={tabs.tripTotalItem}>
                      <Text style={tabs.tripTotalLabel}>REVENUE</Text>
                      <Text style={tabs.tripTotalValue}>Rs {(parseFloat(trip.total_revenue) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</Text>
                    </View>
                    <View style={tabs.tripTotalItem}>
                      <Text style={tabs.tripTotalLabel}>COSTS</Text>
                      <Text style={tabs.tripTotalValue}>Rs {(parseFloat(trip.total_expenses) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</Text>
                    </View>
                    <View style={tabs.tripTotalItem}>
                      <Text style={tabs.tripTotalLabel}>PROFIT</Text>
                      <Text style={tabs.tripTotalValue}>Rs {(parseFloat(trip.profit) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</Text>
                    </View>
                  </View>

                  {/* Add Cost Button */}
                  <TouchableOpacity
                    style={tabs.addCostButton}
                    onPress={() => {
                      setSelectedTripForExpense(trip.id);
                      setCostItems([]);
                      setShowAddExpenseModal(true);
                    }}
                  >
                    <Text style={tabs.addCostButtonText}>+ Add cost</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          ))
        ) : (
          <Text style={tabs.noDataText}>No trips found</Text>
        )}

        <View style={{ height: 30 }} />
      </ScrollView>
    );
  };

  return (
    <>
      <View style={tabs.opsHeader}>
        <View style={{ flex: 1 }}>
          <Text style={tabs.opsTitle}>Operations</Text>
          <Text style={tabs.opsSubtitle}>{monthLabel}</Text>
        </View>
        <View style={tabs.monthNavContainer}>
          <TouchableOpacity style={tabs.monthNavButton} onPress={handlePreviousMonth}>
            <Text style={tabs.monthNavArrow}>‹</Text>
          </TouchableOpacity>
          <Text style={tabs.monthDisplay}>{currentMonth.toLocaleString('en-US', { month: 'short', year: 'numeric' })}</Text>
          <TouchableOpacity style={tabs.monthNavButton} onPress={handleNextMonth}>
            <Text style={tabs.monthNavArrow}>›</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Subtab Navigation */}
      <View style={tabs.opsSubNavigation}>
        {['summary', 'expenses', 'revenue'].map((tab) => (
          <TouchableOpacity
            key={tab}
            onPress={() => setOpsSubTab(tab)}
            style={[tabs.opsSubTab, opsSubTab === tab && tabs.opsSubTabActive]}
          >
            <Text style={[tabs.opsSubTabText, opsSubTab === tab && tabs.opsSubTabTextActive]}>
              {tab === 'revenue' ? 'Revenue' : tab.charAt(0).toUpperCase() + tab.slice(1)}
            </Text>
          </TouchableOpacity>
        ))}
        {opsSubTab === 'expenses' && (
          <TouchableOpacity 
            style={[tabs.opsSubTab, tabs.opsAddExpenseInlineBtn]}
            onPress={() => {
              setShowAddExpenseModal(true);
              setExpenseModalDate(new Date());
              setExpenseTripName('');
              setExpenseAmount('');
              setExpenseNote('');
              setExpenseCategory('fuel');
              setCostItems([]);
              setSelectedTripForExpense(null);
            }}
          >
            <Text style={tabs.opsAddExpenseInlineText}>+ Add</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Tab Content */}
      {opsSubTab === 'summary' && <SummaryTab />}
      {opsSubTab === 'expenses' && <ExpensesTab />}
      {opsSubTab === 'revenue' && <RevenueTab />}

      {/* Add Expense Modal */}
      <Modal
        visible={showAddExpenseModal}
        transparent
        animationType="slide"
        onRequestClose={() => {
          setShowAddExpenseModal(false);
          setCostItems([]);
          setExpenseTripName('');
          setExpenseModalDate(new Date());
        }}
      >
        <View style={tabs.modalOverlay}>
          <View style={tabs.addExpenseModal}>
            <View style={tabs.modalHeader}>
              <Text style={tabs.modalTitle}>Add Expenses</Text>
              <TouchableOpacity onPress={() => {
                setShowAddExpenseModal(false);
                setCostItems([]);
                setExpenseTripName('');
                setExpenseModalDate(new Date());
              }}>
                <Text style={tabs.modalClose}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView 
              style={{ flex: 1 }}
              showsVerticalScrollIndicator={true}
              nestedScrollEnabled={true}
              contentContainerStyle={{ paddingBottom: 16 }}
            >
              <Text style={tabs.dateLabel}>DATE & TRIP NAME</Text>
              <View style={tabs.dateInputRow}>
                <TouchableOpacity 
                  style={tabs.dateInput}
                  onPress={() => setShowExpenseDatePicker(true)}
                >
                  <Text style={{ fontSize: 13, color: '#0d1b2a' }}>
                    {expenseModalDate.toLocaleDateString('en-GB')}
                  </Text>
                </TouchableOpacity>
                <TextInput
                  style={tabs.tripNameInput}
                  placeholder="Trip name (e.g. Deep sea - Tuna run)"
                  editable={true}
                  value={expenseTripName}
                  onChangeText={setExpenseTripName}
                  placeholderTextColor="#9aa8b4"
                />
              </View>

              <Text style={tabs.categoryLabel}>ADD COST ITEM</Text>
              <View style={tabs.categoryGrid}>
                {Object.entries(categoryLabels).map(([key, label]) => (
                  <TouchableOpacity
                    key={key}
                    onPress={() => setExpenseCategory(key)}
                    style={[
                      tabs.categoryOption,
                      expenseCategory === key && tabs.categoryOptionActive,
                    ]}
                  >
                    <View style={[tabs.categoryDot, { backgroundColor: categoryColors[key] }]} />
                    <Text style={tabs.categoryOptionText}>{label}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={tabs.amountLabel}>Rs 0</Text>
              <TextInput
                style={tabs.amountInput}
                placeholder="0"
                keyboardType="decimal-pad"
                value={expenseAmount}
                onChangeText={setExpenseAmount}
              />

              <View style={tabs.quickAmountButtons}>
                {[500, 1000, 2500, 5000].map((val) => (
                  <TouchableOpacity
                    key={val}
                    style={tabs.quickAmountBtn}
                    onPress={() => setExpenseAmount(val.toString())}
                  >
                    <Text style={tabs.quickAmountText}>+{val}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={tabs.noteLabel}>NOTE (OPTIONAL)</Text>
              <TextInput
                style={tabs.noteInput}
                placeholder="e.g. 40L diesel from Negombo pump"
                value={expenseNote}
                onChangeText={setExpenseNote}
                multiline
              />

              <TouchableOpacity 
                style={tabs.addCostToListBtn}
                onPress={handleAddCostItem}
              >
                <Text style={tabs.addCostToListBtnText}>+ Add this cost to list</Text>
              </TouchableOpacity>

              {/* Cost Items Added Section */}
              <Text style={tabs.costItemsLabel}>COST ITEMS ADDED ({costItems.length})</Text>
              {costItems.length > 0 ? (
                <View style={tabs.costItemsList}>
                  {costItems.map((item) => (
                    <View key={item.id} style={tabs.costItemRow}>
                      <View style={tabs.costItemContent}>
                        <Text style={tabs.costItemCategoryText}>{categoryLabels[item.category]}</Text>
                        {item.notes && <Text style={tabs.costItemNoteText}>{item.notes}</Text>}
                      </View>
                      <Text style={tabs.costItemAmountText}>Rs {item.amount.toLocaleString()}</Text>
                      <TouchableOpacity
                        style={tabs.costItemRemoveBtn}
                        onPress={() => handleRemoveCostItem(item.id)}
                      >
                        <Text style={tabs.costItemRemoveBtnText}>×</Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              ) : (
                <Text style={tabs.noCostItemsText}>No cost items added yet</Text>
              )}
            </ScrollView>

            <View style={{ paddingBottom: 8 }}>
              <TouchableOpacity 
                style={[tabs.saveAllExpensesBtn, costItems.length === 0 && tabs.saveAllExpensesBtnDisabled]}
                onPress={handleSaveAllExpenses}
                disabled={costItems.length === 0}
              >
                <Text style={tabs.saveAllExpensesBtnText}>Save All Expenses</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Add Revenue Modal */}
      <Modal
        visible={showAddRevenueModal}
        transparent={false}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => {
          setShowAddRevenueModal(false);
          setRevenueAmount('');
          setRevenueNote('');
          setRevenueTripName('');
        }}
      >
        <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }}>
          <View style={[tabs.modalHeader, { paddingHorizontal: 18, paddingTop: 12 }]}> 
            <View style={{ width: 30 }} />
            <Text style={tabs.modalTitle}>Add Revenue</Text>
            <TouchableOpacity onPress={() => { setShowAddRevenueModal(false); setRevenueAmount(''); setRevenueNote(''); setRevenueTripName(''); }}>
              <Text style={[tabs.modalClose, { fontSize: 22 }]}>✕</Text>
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={{ padding: 18 }}>
            <Text style={tabs.fieldLabel}>DATE & TRIP NAME</Text>
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', marginBottom: 12 }}>
              <TouchableOpacity style={tabs.input} onPress={() => setShowRevenueDatePicker(true)}>
                <Text>{revenueModalDate.toLocaleDateString('en-GB')}</Text>
              </TouchableOpacity>
              <TextInput style={[tabs.input, { flex: 1 }]} placeholder="Trip name (optional)" value={revenueTripName} onChangeText={setRevenueTripName} />
            </View>

            <Text style={tabs.fieldLabel}>AMOUNT</Text>
            <TextInput style={tabs.input} placeholder="0" keyboardType="decimal-pad" value={revenueAmount} onChangeText={setRevenueAmount} />

            <Text style={tabs.fieldLabel}>NOTE (OPTIONAL)</Text>
            <TextInput style={[tabs.input, { minHeight: 80 }]} placeholder="e.g. Sale to Market X" value={revenueNote} onChangeText={setRevenueNote} multiline />

            <TouchableOpacity style={[tabs.addBtn, !revenueAmount && { backgroundColor: '#d7e7fe' }]} onPress={handleSaveRevenue} disabled={!revenueAmount}>
              <Text style={tabs.addBtnText}>Save Revenue</Text>
            </TouchableOpacity>
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* View Revenues Modal */}
      <Modal visible={showViewRevenuesModal} transparent={false} animationType="slide" presentationStyle="fullScreen">
        <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }}>
          <View style={[tabs.modalHeader, { paddingHorizontal: 18, paddingTop: 12 }]}> 
            <View style={{ width: 30 }} />
            <Text style={tabs.modalTitle}>Your Revenues</Text>
            <TouchableOpacity onPress={() => { setShowViewRevenuesModal(false); setUserRevenues([]); }}>
              <Text style={[tabs.modalClose, { fontSize: 22 }]}>✕</Text>
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={{ padding: 18 }}>
            {loadingRevenues ? (
              <Text style={tabs.loadingText}>Loading revenues...</Text>
            ) : userRevenues.length === 0 ? (
              <Text style={tabs.noDataText}>No revenues found</Text>
            ) : (
              userRevenues.map((r) => (
                <View key={r.id} style={tabs.revenueItem}>
                  <View style={{ flex: 1 }}>
                    <Text style={tabs.revenueAmount}>Rs {parseFloat(r.amount).toLocaleString()}</Text>
                    <Text style={tabs.revenueTripName}>{r.trip_name || 'Trip'}</Text>
                    {r.notes ? <Text style={tabs.revenueNotes}>{r.notes}</Text> : null}
                  </View>
                  <Text style={tabs.revenueDate}>{new Date(r.revenue_date).toLocaleDateString('en-GB')}</Text>
                </View>
              ))
            )}
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* Expense Date Picker Modal */}
      <Modal visible={showExpenseDatePicker} transparent={false} animationType="slide" presentationStyle="fullScreen">
        <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }}>
          <View style={[tabs.datePickerHeader, { paddingHorizontal: 18, paddingTop: 12 }]}> 
            <TouchableOpacity onPress={() => setShowExpenseDatePicker(false)}>
              <Text style={[tabs.datePickerClose, { fontSize: 22 }]}>‹</Text>
            </TouchableOpacity>
            <Text style={tabs.datePickerTitle}>Select Date</Text>
            <View style={{ width: 30 }} />
          </View>

          <ScrollView style={tabs.datePickerContent}>
              {/* Generate dates for calendar */}
              {[...Array(31)].map((_, i) => {
                const date = new Date(expenseModalDate.getFullYear(), expenseModalDate.getMonth(), i + 1);
                if (date.getMonth() !== expenseModalDate.getMonth()) return null;
                
                const isSelected = date.toDateString() === expenseModalDate.toDateString();
                const dateStr = date.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
                
                return (
                  <TouchableOpacity
                    key={i}
                    style={[
                      tabs.datePickerOption,
                      isSelected && tabs.datePickerOptionActive
                    ]}
                    onPress={() => {
                      setExpenseModalDate(date);
                      setShowExpenseDatePicker(false);
                    }}
                  >
                    <Text style={[
                      tabs.datePickerOptionText,
                      isSelected && tabs.datePickerOptionTextActive
                    ]}>
                      {dateStr}
                    </Text>
                  </TouchableOpacity>
                );
              })}
          </ScrollView>

          <View style={tabs.datePickerFooter}>
            <TouchableOpacity style={tabs.monthNavButton} onPress={() => setExpenseModalDate(new Date(expenseModalDate.getFullYear(), expenseModalDate.getMonth() - 1, 1))}>
              <Text style={tabs.monthNavArrow}>‹</Text>
            </TouchableOpacity>
            <Text style={tabs.datePickerCurrentMonth}>{expenseModalDate.toLocaleString('en-US', { month: 'long', year: 'numeric' })}</Text>
            <TouchableOpacity style={tabs.monthNavButton} onPress={() => setExpenseModalDate(new Date(expenseModalDate.getFullYear(), expenseModalDate.getMonth() + 1, 1))}>
              <Text style={tabs.monthNavArrow}>›</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </Modal>

      {/* Revenue Date Picker Modal (reuses same calendar UI) */}
      <Modal visible={showRevenueDatePicker} transparent={false} animationType="slide" presentationStyle="fullScreen">
        <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }}>
          <View style={[tabs.datePickerHeader, { paddingHorizontal: 18, paddingTop: 12 }]}> 
            <TouchableOpacity onPress={() => setShowRevenueDatePicker(false)}>
              <Text style={[tabs.datePickerClose, { fontSize: 22 }]}>‹</Text>
            </TouchableOpacity>
            <Text style={tabs.datePickerTitle}>Select Date</Text>
            <View style={{ width: 30 }} />
          </View>

          <ScrollView style={tabs.datePickerContent}>
            {[...Array(31)].map((_, i) => {
              const date = new Date(revenueModalDate.getFullYear(), revenueModalDate.getMonth(), i + 1);
              if (date.getMonth() !== revenueModalDate.getMonth()) return null;
              const isSelected = date.toDateString() === revenueModalDate.toDateString();
              const dateStr = date.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });

              return (
                <TouchableOpacity
                  key={i}
                  style={[
                    tabs.datePickerOption,
                    isSelected && tabs.datePickerOptionActive
                  ]}
                  onPress={() => {
                    setRevenueModalDate(date);
                    setShowRevenueDatePicker(false);
                  }}
                >
                  <Text style={[
                    tabs.datePickerOptionText,
                    isSelected && tabs.datePickerOptionTextActive
                  ]}>
                    {dateStr}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <View style={tabs.datePickerFooter}>
            <TouchableOpacity
              style={tabs.monthNavButton}
              onPress={() => setRevenueModalDate(new Date(revenueModalDate.getFullYear(), revenueModalDate.getMonth() - 1, 1))}
            >
              <Text style={tabs.monthNavArrow}>‹</Text>
            </TouchableOpacity>
            <Text style={tabs.datePickerCurrentMonth}>
              {revenueModalDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
            </Text>
            <TouchableOpacity
              style={tabs.monthNavButton}
              onPress={() => setRevenueModalDate(new Date(revenueModalDate.getFullYear(), revenueModalDate.getMonth() + 1, 1))}
            >
              <Text style={tabs.monthNavArrow}>›</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </Modal>

      {/* Date Range Picker Modal */}
      <Modal
        visible={showDatePickerModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowDatePickerModal(false)}
      >
        <View style={tabs.datePickerOverlay}>
          <View style={tabs.datePickerModal}>
            <View style={tabs.datePickerHeader}>
              <Text style={tabs.datePickerTitle}>
                Select {datePickerMode === 'start' ? 'Start' : 'End'} Date
              </Text>
              <TouchableOpacity onPress={() => setShowDatePickerModal(false)}>
                <Text style={tabs.datePickerClose}>✕</Text>
              </TouchableOpacity>
            </View>

            <View style={tabs.datePickerContent}>
              {[...Array(24)].map((_, i) => {
                const date = new Date();
                date.setMonth(date.getMonth() - (23 - i));
                const dateStr = date.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
                const isSelected = (datePickerMode === 'start' && 
                  date.getFullYear() === startDate.getFullYear() && 
                  date.getMonth() === startDate.getMonth()) ||
                  (datePickerMode === 'end' && 
                  date.getFullYear() === endDate.getFullYear() && 
                  date.getMonth() === endDate.getMonth());
                
                return (
                  <TouchableOpacity
                    key={i}
                    style={[
                      tabs.datePickerOption,
                      isSelected && tabs.datePickerOptionActive
                    ]}
                    onPress={() => {
                      const firstDay = new Date(date.getFullYear(), date.getMonth(), 1);
                      const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0);
                      if (datePickerMode === 'start') {
                        if (firstDay <= endDate) {
                          setStartDate(firstDay);
                          setDatePickerMode('end');
                        }
                      } else {
                        if (lastDay >= startDate) {
                          setEndDate(lastDay);
                          setShowDatePickerModal(false);
                        }
                      }
                    }}
                  >
                    <Text style={[
                      tabs.datePickerOptionText,
                      isSelected && tabs.datePickerOptionTextActive
                    ]}>
                      {dateStr}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
};


// ── BOTTOM NAV ────────────────────────────────────────────────────────────────
const NAV_ITEMS = [
  { key: 'home',      label: 'Home',      icon: 'home', filled: 'home' },
  { key: 'market',    label: 'Market',    icon: 'cart-outline', filled: 'cart' },
  { key: 'community', label: 'Community', icon: 'people-outline', filled: 'people' },
  { key: 'ops',       label: 'Ops',       icon: 'document-outline', filled: 'document' },
  { key: 'profile',   label: 'Profile',   icon: 'person-outline', filled: 'person' },
];

const CommunityStack = createNativeStackNavigator();
const HomeStack = createNativeStackNavigator();

// ── MAIN SCREEN ───────────────────────────────────────────────────────────────
export default function FishermanHomeScreen({ route, navigation }) {
  const user = route?.params?.user || null;
  const [activeTab, setActiveTab] = useState('home');

  const renderTab = () => {
    switch (activeTab) {
      case 'home':
        return (
          <HomeStack.Navigator screenOptions={{ headerShown: false }}>
            <HomeStack.Screen name="HomeMain" component={HomeTab} initialParams={{ user }} />
            <HomeStack.Screen name="Chat" component={ChatScreen} />
          </HomeStack.Navigator>
        );
      case 'market':  return <MarketTab user={user} />;
      case 'community':
        return (
          <CommunityStack.Navigator screenOptions={{ headerShown: false }}>
            <CommunityStack.Screen name="CommunityMain" component={CommunityScreen} initialParams={{ user }} />
            <CommunityStack.Screen name="Chat" component={ChatScreen} />
          </CommunityStack.Navigator>
        );
      case 'ops':     return <OpsTab user={user} />;
      case 'profile':
        // Pass user as route.params so ProfileScreen can use it normally
        return (
          <ProfileScreen
            route={{ params: { user } }}
            navigation={navigation}
          />
        );
      default:
        return (
          <HomeStack.Navigator screenOptions={{ headerShown: false }}>
            <HomeStack.Screen name="HomeMain" component={HomeTab} initialParams={{ user }} />
            <HomeStack.Screen name="Chat" component={ChatScreen} />
          </HomeStack.Navigator>
        );
    }
  };

  return (
    <SafeAreaView style={s.safe}>
      <StatusBar barStyle="dark-content" backgroundColor="#f0f4f8" />
      <View style={s.content}>{renderTab()}</View>
      <View style={s.navbar}>
        {NAV_ITEMS.map((item) => {
          const active = activeTab === item.key;
          return (
            <TouchableOpacity
              key={item.key}
              style={s.navItem}
              onPress={() => setActiveTab(item.key)}
              activeOpacity={0.7}
            >
              <Ionicons 
                name={active ? item.filled : item.icon} 
                size={24} 
                color={active ? '#1a7fc4' : '#9aa8b4'} 
                style={{ marginBottom: 3 }}
              />
              <Text style={[s.navLabel, active && s.navLabelActive]}>{item.label}</Text>
              {active && <View style={s.navDot} />}
            </TouchableOpacity>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

// ── STYLES ────────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  safe:           { flex: 1, backgroundColor: '#f0f4f8' },
  content:        { flex: 1 },
  navbar:         { flexDirection: 'row', backgroundColor: '#ffffff', borderTopWidth: 1, borderTopColor: '#e5eaef', paddingBottom: 8, paddingTop: 8, shadowColor: '#000', shadowOffset: { width: 0, height: -3 }, shadowOpacity: 0.06, shadowRadius: 10, elevation: 12 },
  navItem:        { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 4 },
  navIcon:        { fontSize: 22, marginBottom: 3, opacity: 0.4 },
  navIconActive:  { opacity: 1 },
  navLabel:       { fontSize: 11, fontWeight: '600', color: '#9aa8b4' },
  navLabelActive: { color: '#1a7fc4' },
  navDot:         { width: 5, height: 5, borderRadius: 3, backgroundColor: '#1a7fc4', marginTop: 3 },
});

const tabs = StyleSheet.create({
  scroll:        { flex: 1, paddingHorizontal: 18, paddingTop: 20 },
  banner:        { backgroundColor: '#1a7fc4', borderRadius: 20, padding: 20, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24, shadowColor: '#1a7fc4', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.3, shadowRadius: 12, elevation: 6 },
  bannerGreet:   { fontSize: 13, color: 'rgba(255,255,255,0.75)', marginBottom: 4 },
  bannerName:    { fontSize: 22, fontWeight: '800', color: '#fff', marginBottom: 4 },
  bannerZone:    { fontSize: 13, color: 'rgba(255,255,255,0.8)' },
  boatBadge:     { backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 14, padding: 12, alignItems: 'center' },
  avatarBadge:   { width: 40, height: 40, borderRadius: 20, backgroundColor: '#ffffff', alignItems: 'center', justifyContent: 'center' },
  avatarText:    { color: '#1a7fc4', fontSize: 14, fontWeight: '700' },
  avatarImage:   { width: 40, height: 40, borderRadius: 20, resizeMode: 'cover' },
  boatEmoji:     { fontSize: 28 },
  boatId:        { fontSize: 11, color: '#fff', fontWeight: '700', marginTop: 4 },
  sectionTitle:  { fontSize: 16, fontWeight: '800', color: '#0d1b2a', marginBottom: 14 },
  statsRow:      { flexDirection: 'row', gap: 10, marginBottom: 24 },
  statCard:      { flex: 1, backgroundColor: '#fff', borderRadius: 14, padding: 14, alignItems: 'center', borderTopWidth: 3, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 6, elevation: 2 },
  statIcon:      { fontSize: 22, marginBottom: 6 },
  statValue:     { fontSize: 18, fontWeight: '800', marginBottom: 2 },
  statLabel:     { fontSize: 10, color: '#6b7f90', textAlign: 'center' },
  networkSection: { marginBottom: 18 },
  networkCard: { backgroundColor: '#fff', borderRadius: 14, padding: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 6, elevation: 2, marginBottom: 20 },
  networkItem: { flex: 1, alignItems: 'center' },
  networkIcon: { fontSize: 18, marginBottom: 6 },
  networkNumber: { fontSize: 18, fontWeight: '800', color: '#0d1b2a', marginBottom: 4 },
  networkLabel: { fontSize: 12, color: '#6b7f90' },
  networkDivider: { width: 1, height: 48, backgroundColor: '#eef5ff', marginHorizontal: 8 },
  
  // AI Price Forecast Button
  aiPriceButton: { backgroundColor: '#fff', borderRadius: 14, padding: 14, marginBottom: 20, borderLeftWidth: 4, borderLeftColor: '#9333ea', shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 8, elevation: 3 },
  aiButtonContent: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  aiButtonIconBox: { width: 44, height: 44, borderRadius: 12, backgroundColor: '#f3e8ff', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  aiButtonIcon: { fontSize: 22 },
  aiButtonTextBox: { flex: 1 },
  aiButtonTitle: { fontSize: 15, fontWeight: '800', color: '#0d1b2a', marginBottom: 2 },
  aiButtonSubtitle: { fontSize: 12, color: '#6b7f90' },
  aiButtonArrow: { fontSize: 18, color: '#9333ea', fontWeight: '700' },

  activityCard:  { backgroundColor: '#fff', borderRadius: 14, padding: 14, flexDirection: 'row', alignItems: 'center', marginBottom: 10, shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 6, elevation: 2, gap: 12 },
  activityIcon:  { fontSize: 28 },
  activityTitle: { fontSize: 14, fontWeight: '700', color: '#0d1b2a' },
  activitySub:   { fontSize: 12, color: '#6b7f90', marginTop: 2 },
  statusBadge:   { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
  statusText:    { fontSize: 12, fontWeight: '700' },
  priceCard:     { backgroundColor: '#fff', borderRadius: 14, padding: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 6, elevation: 2 },
  priceFish:     { fontSize: 14, fontWeight: '600', color: '#0d1b2a' },
  priceRight:    { flexDirection: 'row', alignItems: 'center', gap: 8 },
  priceValue:    { fontSize: 14, fontWeight: '700', color: '#374858' },
  priceTrend:    { fontSize: 18, fontWeight: '800' },
  addBtn:        { backgroundColor: '#1a7fc4', borderRadius: 14, height: 52, alignItems: 'center', justifyContent: 'center', marginBottom: 16, shadowColor: '#1a7fc4', shadowOpacity: 0.3, shadowRadius: 8, elevation: 4 },
  addBtnText:    { color: '#fff', fontSize: 15, fontWeight: '700' },
  listingCard:   { backgroundColor: '#fff', borderRadius: 14, padding: 16, flexDirection: 'row', alignItems: 'center', marginBottom: 10, shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 6, elevation: 2, gap: 10 },
  listingFish:   { fontSize: 14, fontWeight: '700', color: '#0d1b2a', flex: 1 },
  listingDetail: { fontSize: 12, color: '#6b7f90' },
  stepHeader:    { flexDirection: 'row', alignItems: 'center', marginBottom: 20 },
  backButton:    { width: 36, height: 36, borderRadius: 12, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#eef5ff' },
  backButtonText:{ fontSize: 18, color: '#1a7fc4' },
  stepTitle:     { fontSize: 18, fontWeight: '800', color: '#0d1b2a' },
  stepSubtitle:  { fontSize: 12, color: '#6b7f90', marginTop: 4 },
  saveDraftButton: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: '#d7e7fe', backgroundColor: '#fff' },
  saveDraftText: { fontSize: 11, color: '#1a7fc4', fontWeight: '700' },
  stepNavRow:    { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 20 },
  stepNavItem:   { alignItems: 'center', flex: 1 },
  stepCircle:    { width: 30, height: 30, borderRadius: 16, borderWidth: 1, borderColor: '#d7e7fe', backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  stepCircleActive: { backgroundColor: '#1a7fc4', borderColor: '#1a7fc4' },
  stepCircleComplete: { backgroundColor: '#0f9f5e', borderColor: '#0f9f5e' },
  stepNumber:    { fontSize: 12, fontWeight: '700', color: '#6b7f90' },
  stepNumberActive: { color: '#fff' },
  stepLabel:     { fontSize: 10, color: '#6b7f90', marginTop: 0 },
  stepLabelActive: { color: '#1a7fc4' },
  stepLabelComplete: { color: '#0f9f5e' },
  sectionHeader: { fontSize: 20, fontWeight: '900', color: '#0d1b2a', marginBottom: 6 },
  sectionSubtext:{ fontSize: 13, color: '#6b7f90', marginBottom: 20, lineHeight: 20 },
  fieldLabel:    { fontSize: 12, fontWeight: '700', color: '#0d1b2a', marginBottom: 10, textTransform: 'uppercase', letterSpacing: 0.6 },
  photoCard:     { backgroundColor: '#fff', borderRadius: 18, padding: 16, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#d7e7fe', marginBottom: 18 },
  photoPlaceholder: { width: 60, height: 60, borderRadius: 16, borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#d7e7fe', alignItems: 'center', justifyContent: 'center' },
  photoPlus:     { fontSize: 28, color: '#1a7fc4' },
  photoPreview:  { width: 60, height: 60, borderRadius: 16 },
  photoTitle:    { fontSize: 14, fontWeight: '800', color: '#0d1b2a' },
  photoSubtitle: { fontSize: 12, color: '#6b7f90', marginTop: 4 },
  inputCard:     { backgroundColor: '#fff', borderRadius: 18, padding: 16, borderWidth: 1, borderColor: '#d7e7fe', marginBottom: 20 },
  inputCardLabel:{ fontSize: 12, fontWeight: '700', color: '#6b7f90', marginBottom: 10 },
  textInputRow:  { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 14, backgroundColor: '#f8fafc', paddingHorizontal: 14, paddingVertical: 10 },
  inputIcon:     { fontSize: 18 },
  textInput:     { flex: 1, fontSize: 14, color: '#0d1b2a', padding: 0 },
  quantityRow:   { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#fff', borderRadius: 18, borderWidth: 1, borderColor: '#d7e7fe', paddingHorizontal: 10, paddingVertical: 8, marginBottom: 14 },
  quantityButton:{ width: 42, height: 42, borderRadius: 14, backgroundColor: '#eef5ff', alignItems: 'center', justifyContent: 'center' },
  quantityButtonText: { fontSize: 22, fontWeight: '800', color: '#1a7fc4' },
  quantityDisplay:{ flex: 1, alignItems: 'center' },
  quantityValue: { fontSize: 24, fontWeight: '900', color: '#0d1b2a' },
  quantityUnit:  { fontSize: 12, color: '#6b7f90', marginTop: 4 },
  quickButtonsRow:{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 20 },
  quickButton:   { backgroundColor: '#eef5ff', borderRadius: 12, paddingVertical: 10, paddingHorizontal: 14, marginRight: 10, marginBottom: 10 },
  quickButtonActive: { backgroundColor: '#1a7fc4' },
  quickButtonText:{ fontSize: 12, fontWeight: '700', color: '#1a7fc4' },
  qualityCard:   { backgroundColor: '#f8fafc', borderRadius: 16, padding: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1, borderColor: '#eceff4', marginBottom: 12 },
  qualityCardSelected: { backgroundColor: '#def3ff', borderColor: '#1a7fc4' },
  qualityCardTitle:{ fontSize: 14, fontWeight: '800', color: '#0d1b2a', marginBottom: 4 },
  qualityCardText: { fontSize: 12, color: '#6b7f90', lineHeight: 18 },
  radioOuter:    { width: 22, height: 22, borderRadius: 12, borderWidth: 1.5, borderColor: '#d7e7fe', alignItems: 'center', justifyContent: 'center' },
  radioSelected: { borderColor: '#1a7fc4' },
  radioInner:    { width: 10, height: 10, borderRadius: 6, backgroundColor: '#1a7fc4' },
  dropdownInput: { backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: '#d7e7fe', paddingHorizontal: 16, paddingVertical: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 30 },
  dropdownText:  { fontSize: 14, color: '#0d1b2a' },
  dropdownArrow: { fontSize: 16, color: '#6b7f90' },
  modalOverlay:  { flex: 1, backgroundColor: 'rgba(0,0,0,0.25)', justifyContent: 'center', alignItems: 'center' },
  suggestionCard: { backgroundColor: '#fff', borderRadius: 18, padding: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18, borderWidth: 1, borderColor: '#e2efff', shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 10, elevation: 2 },
  suggestionTitle: { fontSize: 14, fontWeight: '800', color: '#0d1b2a', marginBottom: 4 },
  suggestionText: { fontSize: 12, color: '#6b7f90', lineHeight: 18 },
  suggestionActionBtn: { backgroundColor: '#1a7fc4', borderRadius: 14, paddingVertical: 10, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  suggestionActionText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  optionRow: { flexDirection: 'row', gap: 12, marginBottom: 20 },
  optionBox: { flex: 1, borderRadius: 18, backgroundColor: '#f8fbff', borderWidth: 1, borderColor: '#d7e7fe', padding: 16 },
  optionBoxActive: { backgroundColor: '#e7f3ff', borderColor: '#1a7fc4' },
  optionIcon: { fontSize: 18, marginBottom: 8 },
  optionTitle: { fontSize: 14, fontWeight: '800', color: '#0d1b2a', marginBottom: 4 },
  optionSubtitle: { fontSize: 12, color: '#6b7f90', lineHeight: 18 },
  priceBlock: { backgroundColor: '#fff', borderRadius: 18, borderWidth: 1, borderColor: '#d7e7fe', padding: 16, marginBottom: 20 },
  priceBlockLabel: { fontSize: 12, fontWeight: '700', color: '#6b7f90', marginBottom: 10 },
  priceInputRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#eef5ff', borderRadius: 16, paddingHorizontal: 14, paddingVertical: 14 },
  priceCurrency: { fontSize: 16, fontWeight: '800', color: '#1a7fc4', marginRight: 10 },
  priceInput: { flex: 1, fontSize: 28, fontWeight: '900', color: '#0d1b2a', padding: 0 },
  priceUnit: { fontSize: 16, color: '#6b7f90', marginLeft: 10 },
  priceChip: { backgroundColor: '#eef5ff', paddingVertical: 10, paddingHorizontal: 16, borderRadius: 14, borderWidth: 1, borderColor: '#d7e7fe', marginRight: 10 },
  priceChipActive: { backgroundColor: '#1a7fc4', borderColor: '#1a7fc4' },
  priceChipText: { fontSize: 12, fontWeight: '700', color: '#1a7fc4' },
  estimateCard: { backgroundColor: '#eef5ff', borderRadius: 18, padding: 18, marginBottom: 20 },
  estimateLabel: { fontSize: 12, color: '#6b7f90', marginBottom: 6 },
  estimateValue: { fontSize: 24, fontWeight: '900', color: '#1a7fc4', marginBottom: 4 },
  estimateMeta: { fontSize: 12, color: '#6b7f90' },
  numberControlBtn: { width: 50, height: 50, borderRadius: 16, backgroundColor: '#eef5ff', alignItems: 'center', justifyContent: 'center' },
  numberControlText: { fontSize: 22, fontWeight: '800', color: '#1a7fc4' },
  deliveryCard: { backgroundColor: '#fff', borderRadius: 18, borderWidth: 1, borderColor: '#d7e7fe', padding: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  deliveryCardActive: { borderColor: '#1a7fc4', backgroundColor: '#e7f3ff' },
  deliveryTitle: { fontSize: 14, fontWeight: '800', color: '#0d1b2a', marginBottom: 4 },
  deliveryDescription: { fontSize: 12, color: '#6b7f90' },
  locationCard: { backgroundColor: '#fff', borderRadius: 18, borderWidth: 1, borderColor: '#d7e7fe', padding: 16, marginTop: 16, marginBottom: 20 },
  locationLabel: { fontSize: 12, color: '#6b7f90', marginBottom: 8 },
  locationText: { fontSize: 14, fontWeight: '700', color: '#0d1b2a' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 10 },
  tagChip: { paddingVertical: 10, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1, borderColor: '#d7e7fe', backgroundColor: '#fff', marginBottom: 10 },
  tagChipActive: { backgroundColor: '#1a7fc4', borderColor: '#1a7fc4' },
  tagChipText: { fontSize: 12, fontWeight: '700', color: '#1a7fc4' },
  settingsRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#fff', borderRadius: 18, borderWidth: 1, borderColor: '#d7e7fe', padding: 16, marginBottom: 12 },
  settingsTextBlock: { flex: 1, paddingRight: 10 },
  settingsLabel: { fontSize: 14, fontWeight: '800', color: '#0d1b2a' },
  settingsSubtext: { fontSize: 12, color: '#6b7f90', marginTop: 4 },
  reviewCard: { backgroundColor: '#fff', borderRadius: 24, padding: 18, marginBottom: 18, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 10, elevation: 3 },
  reviewCardHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  reviewIconCircle: { width: 56, height: 56, borderRadius: 28, backgroundColor: '#eef9f0', alignItems: 'center', justifyContent: 'center' },
  reviewIcon: { fontSize: 24 },
  reviewFishTitle: { fontSize: 16, fontWeight: '900', color: '#0d1b2a' },
  reviewMeta: { fontSize: 12, color: '#6b7f90', marginTop: 4 },
  reviewRating: { fontSize: 12, color: '#f59e0b', marginTop: 4 },
  certifiedBadge: { backgroundColor: '#e6f8ef', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 6, alignSelf: 'flex-start' },
  certifiedText: { fontSize: 12, fontWeight: '800', color: '#0f9f5e' },
  reviewItemRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#eef5ff' },
  publishedIconCircle: { width: 96, height: 96, borderRadius: 48, backgroundColor: '#eaf9f0', alignItems: 'center', justifyContent: 'center', marginBottom: 24, borderWidth: 1, borderColor: '#b7ebd0' },
  publishedIcon: { fontSize: 40, color: '#17a97a' },
  publishedTitle: { fontSize: 24, fontWeight: '900', color: '#0f9f5e', marginBottom: 8, marginTop: 4 },
  publishedSubtitle: { fontSize: 14, color: '#6b7f90', textAlign: 'center', paddingHorizontal: 24, marginBottom: 24, lineHeight: 20 },
  publishedStatsRow: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: '#fff', borderRadius: 18, padding: 16, marginBottom: 20, shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 8, elevation: 2 },
  publishedStatItem: { flex: 1, alignItems: 'center' },
  publishedStatValue: { fontSize: 18, fontWeight: '900', color: '#1a7fc4' },
  publishedStatLabel: { fontSize: 10, color: '#6b7f90', marginTop: 6, letterSpacing: 0.5 },
  publishedNoteCard: { backgroundColor: '#fff', borderRadius: 18, padding: 16, borderWidth: 1, borderColor: '#d7e7fe', marginBottom: 24, shadowColor: '#000', shadowOpacity: 0.03, shadowRadius: 8, elevation: 2 },
  publishedNoteText: { fontSize: 12, color: '#1a7fc4', lineHeight: 18 },
  listAnotherBtn: { backgroundColor: '#1a7fc4', borderRadius: 18, paddingVertical: 14, paddingHorizontal: 24, alignItems: 'center', justifyContent: 'center', alignSelf: 'center', minWidth: 220, shadowColor: '#1a7fc4', shadowOpacity: 0.25, shadowRadius: 12, elevation: 4 },
  listAnotherBtnText: { color: '#fff', fontSize: 15, fontWeight: '800' },
  reviewItemLabel: { fontSize: 12, color: '#6b7f90' },
  reviewItemValue: { fontSize: 13, fontWeight: '700', color: '#0d1b2a' },
  featureCard: { backgroundColor: '#eef5ff', borderRadius: 18, padding: 16, borderWidth: 1, borderColor: '#d7e7fe', marginBottom: 16 },
  featureCardTitle: { fontSize: 14, fontWeight: '800', color: '#0d1b2a', marginBottom: 6 },
  featureCardSubtitle: { fontSize: 12, color: '#6b7f90' },
  modalCard:     { width: '90%', backgroundColor: '#fff', borderRadius: 24, padding: 20, shadowColor: '#000', shadowOpacity: 0.16, shadowRadius: 16, elevation: 8 },
  modalTitle:    { fontSize: 16, fontWeight: '800', color: '#0d1b2a', marginBottom: 16 },
  modalEmpty:    { fontSize: 14, color: '#6b7f90', textAlign: 'center', marginTop: 20 },
  zoneItem:      { paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: '#eef5ff' },
  zoneItemText:  { fontSize: 14, fontWeight: '700', color: '#0d1b2a' },
  zoneItemRegion:{ fontSize: 12, color: '#6b7f90', marginTop: 4 },
  modalCloseBtn: { marginTop: 16, paddingVertical: 14, borderRadius: 14, backgroundColor: '#eef5ff', alignItems: 'center' },
  modalCloseText:{ fontSize: 14, fontWeight: '700', color: '#1a7fc4' },
  input:         { backgroundColor: '#fff', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, borderWidth: 1, borderColor: '#d7e7fe', fontSize: 14, color: '#0d1b2a', marginBottom: 14 },
  marketTopRow:  { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 22 },
  marketHeaderBlock: { flex: 1, marginRight: 16 },
  marketActionBtn:{ backgroundColor: '#1a7fc4', borderRadius: 18, paddingVertical: 16, paddingHorizontal: 24, alignItems: 'center', justifyContent: 'center', width: 160, shadowColor: '#1a7fc4', shadowOpacity: 0.24, shadowRadius: 10, elevation: 4 },
  marketActionBtnText: { color: '#fff', fontSize: 15, fontWeight: '800' },
  marketTitle:   { fontSize: 24, fontWeight: '900', color: '#0d1b2a', marginBottom: 6 },
  marketSubtitle:{ fontSize: 14, color: '#6b7f90', lineHeight: 20, flexShrink: 1 },
  marketSummaryRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginBottom: 20 },
  marketSummaryCard: { flex: 1, backgroundColor: '#fff', borderRadius: 20, padding: 16, borderWidth: 1, borderColor: '#eef5ff', shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 8, elevation: 2 },
  marketSummaryCardAlt: { flex: 1, backgroundColor: '#f5fbff', borderRadius: 20, padding: 16, borderWidth: 1, borderColor: '#d7e7fe', shadowColor: '#000', shadowOpacity: 0.03, shadowRadius: 8, elevation: 2 },
  marketSummaryCardActive: { flex: 1, backgroundColor: '#e7f3ff', borderRadius: 20, padding: 16, borderWidth: 1, borderColor: '#1a7fc4', shadowColor: '#1a7fc4', shadowOpacity: 0.06, shadowRadius: 10, elevation: 3 },
  marketSummaryLabel:{ fontSize: 12, color: '#6b7f90', marginBottom: 8 },
  marketSummaryValue:{ fontSize: 20, fontWeight: '800', color: '#0d1b2a' },
  searchCard:    { backgroundColor: '#fff', borderRadius: 20, padding: 16, marginBottom: 18, borderWidth: 1, borderColor: '#eef5ff', shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 8, elevation: 2 },
  searchPlaceholder:{ fontSize: 14, color: '#6b7f90', marginBottom: 14 },
  searchButtonsRow:{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  searchFilterBtn:{ flex: 1, backgroundColor: '#eef5ff', borderRadius: 14, paddingVertical: 12, alignItems: 'center', justifyContent: 'center' },
  searchFilterText:{ fontSize: 13, fontWeight: '700', color: '#1a7fc4' },
  searchRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#f5fbff', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10 },
  searchIcon: { fontSize: 18, color: '#6b7f90', marginRight: 8 },
  searchInput: { flex: 1, fontSize: 14, color: '#0d1b2a', padding: 0 },
  searchSettingsBtn: { marginLeft: 8, width: 40, height: 40, borderRadius: 10, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#eef5ff' },
  searchSettingsIcon: { fontSize: 16, color: '#1a7fc4' },
  searchChipsRow: { flexDirection: 'row', marginTop: 12, gap: 10 },
  sortChip: { backgroundColor: '#fff', borderRadius: 14, paddingVertical: 8, paddingHorizontal: 12, borderWidth: 1, borderColor: '#eef5ff', marginRight: 10 },
  sortChipActive: { backgroundColor: '#1a7fc4', borderRadius: 14, paddingVertical: 8, paddingHorizontal: 12, borderWidth: 1, borderColor: '#1a7fc4', marginRight: 10 },
  sortChipText: { fontSize: 12, fontWeight: '700', color: '#1a7fc4' },
  sortChipTextActive: { fontSize: 12, fontWeight: '700', color: '#fff' },
  filterRow:     { flexDirection: 'row', gap: 10, marginBottom: 24 },
  filterChip:    { backgroundColor: '#eef5ff', borderRadius: 16, paddingVertical: 10, paddingHorizontal: 14 },
  filterChipText:{ fontSize: 12, fontWeight: '700', color: '#1a7fc4' },
  filterChipActive: { backgroundColor: '#1a7fc4', borderRadius: 16, paddingVertical: 10, paddingHorizontal: 14 },
  filterChipTextActive: { fontSize: 12, fontWeight: '700', color: '#fff' },

  // Modern Marketplace Listing Styles
  activeListingsHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 20, marginBottom: 16 },
  activeListingsCount: { fontSize: 13, color: '#6b7f90', fontWeight: '600' },
  modernListingCard: { backgroundColor: '#fff', borderRadius: 14, overflow: 'hidden', marginBottom: 12, flexDirection: 'row', shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 8, elevation: 2, padding: 10 },
  listingImageContainer: { width: 88, height: 88, backgroundColor: '#f0f4f8', justifyContent: 'center', alignItems: 'center', margin: 8, borderRadius: 12 },
  imagePlaceholder: { width: 78, height: 78, borderRadius: 10, backgroundColor: '#e5eaef', justifyContent: 'center', alignItems: 'center', borderWidth: 1.2, borderStyle: 'dashed', borderColor: '#c5d9ed' },
  imagePlaceholderIcon: { fontSize: 30 },
  cardImage: { width: 88, height: 88, borderRadius: 12, resizeMode: 'cover' },
  activityImage: { width: 50, height: 50, borderRadius: 10, resizeMode: 'cover' },
  activityIconContainer: { width: 50, height: 50, borderRadius: 10, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f0f4f8' },
  listingContentContainer: { flex: 1, paddingVertical: 8, paddingRight: 56, justifyContent: 'center' },
  listingTopRow: { marginBottom: 6 },
  iconBtn: { backgroundColor: '#eef5ff', borderRadius: 8, paddingVertical: 6, paddingHorizontal: 10, borderWidth: 1, borderColor: '#d7e7fe' },
  iconBtnText: { fontSize: 12, color: '#1a7fc4', fontWeight: '700' },
  listingFishName: { fontSize: 15, fontWeight: '800', color: '#0d1b2a', marginBottom: 4 },
  listingLocation: { fontSize: 12, color: '#6b7f90', marginBottom: 2 },
  listingSeller: { fontSize: 11, color: '#9aa8b4', marginTop: 2 },
  listingPrice: { fontSize: 16, fontWeight: '800', color: '#0d1b2a', marginBottom: 4 },
  listingMetaRow: { flexDirection: 'row', gap: 6, marginBottom: 10, flexWrap: 'wrap' },
  actionCircle: { position: 'absolute', right: -16, top: 12, width: 44, height: 44, borderRadius: 22, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#eef5ff', shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 8, elevation: 6 },
  actionMenu: { position: 'absolute', right: -16, top: 64, backgroundColor: '#fff', padding: 8, borderRadius: 10, borderWidth: 1, borderColor: '#eef5ff', shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 10, elevation: 8 },
  actionMenuItem: { paddingVertical: 6, paddingHorizontal: 12, borderRadius: 8, backgroundColor: '#f7fbff' },
  actionMenuText: { fontSize: 13, fontWeight: '700', color: '#1a7fc4' },
  metaBadge: { backgroundColor: '#f0f4f8', borderRadius: 10, paddingVertical: 5, paddingHorizontal: 10, borderWidth: 0.5, borderColor: '#d7e7fe' },
  metaBadgeText: { fontSize: 11, fontWeight: '600', color: '#6b7f90' },
  metaBadgePrimary: { backgroundColor: '#e7f3ff', borderRadius: 10, paddingVertical: 5, paddingHorizontal: 10, borderWidth: 0.5, borderColor: '#1a7fc4' },
  metaBadgePrimaryText: { fontSize: 11, fontWeight: '700', color: '#1a7fc4' },
  listingFooterRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  listingWeight: { fontSize: 12, fontWeight: '600', color: '#0d1b2a' },
  orderNowBtn: { backgroundColor: '#1a7fc4', borderRadius: 12, paddingVertical: 8, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center', minWidth: 140 },
  orderNowBtnText: { color: '#fff', fontSize: 11, fontWeight: '700' },

  // Empty State
  emptyStateCard: { backgroundColor: '#fff', borderRadius: 18, padding: 40, alignItems: 'center', marginBottom: 16, shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 6, elevation: 2 },
  emptyStateIcon: { fontSize: 48, marginBottom: 16 },
  emptyStateTitle: { fontSize: 18, fontWeight: '800', color: '#0d1b2a', marginBottom: 8, textAlign: 'center' },
  emptyStateText: { fontSize: 13, color: '#6b7f90', textAlign: 'center', lineHeight: 20 },

  // Operations Tab Styles
  summaryHeroCard: { backgroundColor: '#1a7fc4', borderRadius: 24, padding: 22, marginBottom: 18, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', shadowColor: '#1a7fc4', shadowOpacity: 0.18, shadowRadius: 20, elevation: 8 },
  summaryMiniRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginBottom: 18 },
  summaryMiniRowCentered: { flexDirection: 'row', justifyContent: 'center', marginBottom: 18 },
  summaryMiniCard: { flex: 1, backgroundColor: '#fff', borderRadius: 18, padding: 16, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 8, elevation: 3 },
  summaryMiniLabel: { fontSize: 12, color: '#6b7f90', marginBottom: 8 },
  summaryMiniValue: { fontSize: 18, fontWeight: '800', color: '#0d1b2a', marginBottom: 4 },
  summaryMiniSub: { fontSize: 12, color: '#17a97a' },
  chartCard: { backgroundColor: '#fff', borderRadius: 24, padding: 18, marginBottom: 18, shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 8, elevation: 4 },
  chartHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  chartSubText: { fontSize: 12, color: '#6b7f90' },
  chartBars: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', height: 150, marginTop: 18 },
  chartColumn: { alignItems: 'center', justifyContent: 'flex-end', width: 40 },
  chartGroup: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', marginBottom: 10, minHeight: 120 },
  chartBar: { width: 10, borderRadius: 6, marginHorizontal: 2 },
  chartBarRevenue: { backgroundColor: '#1a7fc4' },
  chartBarCost: { backgroundColor: '#ef4444' },
  chartMonth: { fontSize: 10, color: '#6b7f90' },
  chartLegendRow: { flexDirection: 'row', justifyContent: 'flex-start', marginTop: 16 },
  chartLegendItem: { flexDirection: 'row', alignItems: 'center', marginRight: 20 },
  chartLegendDot: { width: 8, height: 8, borderRadius: 4 },
  chartLegendLabel: { fontSize: 12, color: '#6b7f90' },
  expenseBreakdownCard: { backgroundColor: '#fff', borderRadius: 24, padding: 18, shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 8, elevation: 4 },
  breakdownHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  breakdownLink: { fontSize: 12, color: '#1a7fc4', fontWeight: '700' },
  breakdownItem: { marginBottom: 14 },
  breakdownLabel: { fontSize: 12, color: '#6b7f90', marginBottom: 8 },
  breakdownProgressTrack: { height: 8, backgroundColor: '#eef5ff', borderRadius: 999, overflow: 'hidden', marginBottom: 8 },
  breakdownProgressFill: { height: '100%', borderRadius: 999 },
  breakdownAmount: { fontSize: 13, fontWeight: '700', color: '#0d1b2a' },
  breakdownEmpty: { fontSize: 14, color: '#6b7f90', textAlign: 'center', marginTop: 14 },
  revenueSummaryCard: { backgroundColor: '#fff', borderRadius: 18, padding: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20, shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 8, elevation: 2 },
  revenueSummaryLabel: { fontSize: 12, color: '#6b7f90', marginBottom: 6 },
  revenueSummaryValue: { fontSize: 24, fontWeight: '900', color: '#0f9f5e', marginBottom: 4 },
  revenueSummaryMeta: { fontSize: 12, color: '#6b7f90' },
  revenueCircle: { width: 80, height: 80, borderRadius: 40, backgroundColor: '#eef9f0', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#17a97a' },
  revenueCircleValue: { fontSize: 24, fontWeight: '900', color: '#0f9f5e' },
  revenueCircleLabel: { fontSize: 10, color: '#6b7f90', marginTop: 4 },
  revenueBreakdownCard: { backgroundColor: '#fff', borderRadius: 18, padding: 16, marginBottom: 20, shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 8, elevation: 2 },
  breakdownNote: { fontSize: 11, color: '#9aa8b4', marginTop: 2 },
  loadingText: { fontSize: 14, color: '#6b7f90', textAlign: 'center', marginTop: 40 },
  opsHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18, paddingHorizontal: 18, gap: 12 },
  opsTitle: { fontSize: 28, fontWeight: '900', color: '#0d1b2a' },
  opsSubtitle: { fontSize: 13, color: '#6b7f90', marginTop: 4 },
  opsAddButton: { backgroundColor: '#eef5ff', borderRadius: 14, paddingVertical: 10, paddingHorizontal: 16, borderWidth: 1, borderColor: '#d7e7fe' },
  opsAddButtonText: { color: '#1a7fc4', fontWeight: '700', fontSize: 13 },
  opsSubNavigation: { flexDirection: 'row', backgroundColor: '#eef4fb', borderRadius: 999, padding: 6, marginBottom: 16, marginHorizontal: 18 },
  opsSubTab: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 999 },
  opsSubTabActive: { backgroundColor: '#fff' },
  opsSubTabText: { fontSize: 13, fontWeight: '700', color: '#9aa8b4' },
  opsSubTabTextActive: { color: '#1a7fc4' },
  opsAddExpenseInlineBtn: { backgroundColor: '#1a7fc4', marginLeft: 'auto' },
  opsAddExpenseInlineText: { color: '#fff', fontWeight: '700', fontSize: 13 },

  // Profit Card
  profitCard: { borderRadius: 20, padding: 20, marginBottom: 20, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 12, elevation: 8 },
  profitLabel: { fontSize: 13, color: 'rgba(255,255,255,0.75)', marginBottom: 8 },
  profitValue: { fontSize: 32, fontWeight: '800', color: '#fff', marginBottom: 4 },
  profitChange: { fontSize: 12, color: 'rgba(255,255,255,0.8)', marginBottom: 12 },
  profitBar: { height: 6, backgroundColor: 'rgba(255,255,255,0.3)', borderRadius: 3, overflow: 'hidden', marginBottom: 12 },
  profitBarFill: { height: '100%', backgroundColor: 'rgba(255,255,255,0.8)' },
  profitRowInfo: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  profitRowText: { fontSize: 12, color: 'rgba(255,255,255,0.8)' },
  profitCircle: { width: 80, height: 80, borderRadius: 40, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  profitPercent: { fontSize: 24, fontWeight: '800', color: '#fff' },
  profitPercentLabel: { fontSize: 11, color: 'rgba(255,255,255,0.8)' },
  profitStatsRow: { flexDirection: 'row', alignItems: 'center', marginTop: 12, justifyContent: 'space-between' },
  profitStatBlock: { backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 16, paddingVertical: 10, paddingHorizontal: 12, minWidth: 104 },
  profitStatLabel: { fontSize: 10, color: 'rgba(255,255,255,0.85)' },
  profitStatValue: { fontSize: 14, fontWeight: '800', color: '#fff', marginTop: 4 },

  // Expenses Tab
  totalExpensesCard: { backgroundColor: '#ffe5e5', borderRadius: 14, padding: 20, marginBottom: 20, alignItems: 'center', shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 6, elevation: 2 },
  totalExpensesLabel: { fontSize: 12, color: '#8b5a5a', marginBottom: 8 },
  totalExpensesValue: { fontSize: 28, fontWeight: '800', color: '#ef4444', marginBottom: 4 },
  totalExpensesPercent: { fontSize: 12, color: '#8b5a5a' },

  expenseItem: { backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderLeftWidth: 4, shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 6, elevation: 2 },
  expenseCategory: { fontSize: 14, fontWeight: '600', color: '#0d1b2a', marginBottom: 2 },
  expensePercent: { fontSize: 12, color: '#6b7f90' },
  expenseAmount: { fontSize: 16, fontWeight: '800', color: '#374858' },

  orderCard: { backgroundColor: '#fff', borderRadius: 18, padding: 16, marginBottom: 14, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 8, elevation: 3 },
  orderRowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  orderFish: { fontSize: 16, fontWeight: '800', color: '#0d1b2a' },
  orderDetail: { fontSize: 12, color: '#6b7f90', marginBottom: 6 },
  orderAmount: { fontSize: 14, fontWeight: '700', color: '#0d1b2a', marginBottom: 6 },
  orderBuyer: { fontSize: 12, color: '#6b7f90', marginBottom: 2 },
  orderDate: { fontSize: 12, color: '#6b7f90' },
  orderStatusLabel: { fontSize: 12, fontWeight: '700', textTransform: 'capitalize', paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999 },
  orderStatusPending: { backgroundColor: '#f5f5f5', color: '#6b7f90' },
  orderStatusAccepted: { backgroundColor: '#dbeafe', color: '#1e40af' },
  orderStatusCompleted: { backgroundColor: '#dcfce7', color: '#166534' },
  orderStatusRejected: { backgroundColor: '#fee2e2', color: '#b91c1c' },
  orderActionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  orderActionBtn: { borderRadius: 12, paddingVertical: 10, paddingHorizontal: 14, minWidth: 92, alignItems: 'center' },
  orderActionAccept: { backgroundColor: '#1a7fc4' },
  orderActionReject: { backgroundColor: '#ef4444' },
  orderActionComplete: { backgroundColor: '#17a97a' },
  orderActionText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  noDataText: { textAlign: 'center', color: '#6b7f90', marginTop: 20 },

  addExpenseBtn: { backgroundColor: 'rgba(26, 127, 196, 0.1)', borderRadius: 12, height: 48, alignItems: 'center', justifyContent: 'center', marginTop: 20, borderWidth: 1, borderColor: '#1a7fc4', borderStyle: 'dashed' },
  addExpenseBtnText: { color: '#1a7fc4', fontSize: 15, fontWeight: '700' },
  addRevenueMainBtn: { backgroundColor: '#17a97a', borderRadius: 999, paddingVertical: 12, paddingHorizontal: 24, alignItems: 'center', justifyContent: 'center' },
  addRevenueMainBtnText: { fontSize: 15, fontWeight: '800', color: '#fff' },
  viewRevenuesBtn: { backgroundColor: '#fff', borderRadius: 999, paddingVertical: 12, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#d7e7fe' },
  viewRevenuesBtnText: { fontSize: 14, fontWeight: '700', color: '#1a7fc4' },
  revenueItem: { backgroundColor: '#f8fafc', borderRadius: 12, padding: 12, marginBottom: 12, flexDirection: 'row', alignItems: 'center' },
  revenueAmount: { fontSize: 16, fontWeight: '800', color: '#17a97a' },
  revenueTripName: { fontSize: 12, color: '#6b7f90' },
  revenueNotes: { fontSize: 12, color: '#0d1b2a', marginTop: 6 },
  revenueDate: { fontSize: 12, color: '#6b7f90', marginLeft: 12 },

  // Trips Tab
  tripCard: { backgroundColor: '#fff', borderRadius: 14, padding: 16, marginBottom: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 6, elevation: 2 },
  tripDate: { fontSize: 14, fontWeight: '700', color: '#0d1b2a', marginBottom: 4 },
  tripRevenue: { fontSize: 12, color: '#6b7f90', marginBottom: 2 },
  tripCatch: { fontSize: 12, color: '#6b7f90' },
  tripBadge: { borderRadius: 8, paddingHorizontal: 12, paddingVertical: 6 },
  tripStatus: { fontSize: 12, fontWeight: '700' },

  // Add Expense Modal
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  addExpenseModal: { backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '95%', flexDirection: 'column', paddingHorizontal: 20, paddingTop: 20, flex: 1 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: '#eceff4' },
  modalTitle: { fontSize: 18, fontWeight: '800', color: '#0d1b2a' },
  modalClose: { fontSize: 24, color: '#9aa8b4' },

  categoryLabel: { fontSize: 12, fontWeight: '700', color: '#6b7f90', marginBottom: 12, textTransform: 'uppercase' },
  categoryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 20 },
  categoryOption: { width: '32%', borderRadius: 12, borderWidth: 1, borderColor: '#e5eaef', padding: 12, alignItems: 'center' },
  categoryOptionActive: { borderColor: '#1a7fc4', backgroundColor: 'rgba(26, 127, 196, 0.05)' },
  categoryDot: { width: 8, height: 8, borderRadius: 4, marginBottom: 6 },
  categoryOptionText: { fontSize: 12, fontWeight: '600', color: '#374858', textAlign: 'center' },

  amountLabel: { fontSize: 12, fontWeight: '700', color: '#6b7f90', marginBottom: 8, textTransform: 'uppercase' },
  amountInput: { backgroundColor: '#f5f7fa', borderRadius: 12, padding: 14, fontSize: 16, color: '#0d1b2a', marginBottom: 12, fontWeight: '600' },

  quickAmountButtons: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  quickAmountBtn: { flex: 1, borderRadius: 8, borderWidth: 1, borderColor: '#1a7fc4', paddingVertical: 8, alignItems: 'center' },
  quickAmountText: { color: '#1a7fc4', fontSize: 12, fontWeight: '600' },

  noteLabel: { fontSize: 12, fontWeight: '700', color: '#6b7f90', marginBottom: 8, textTransform: 'uppercase' },
  noteInput: { backgroundColor: '#f5f7fa', borderRadius: 12, padding: 12, fontSize: 14, color: '#0d1b2a', height: 80, textAlignVertical: 'top', marginBottom: 16 },

  saveExpenseBtn: { backgroundColor: '#1a7fc4', borderRadius: 12, height: 52, alignItems: 'center', justifyContent: 'center', shadowColor: '#1a7fc4', shadowOpacity: 0.3, shadowRadius: 8, elevation: 4 },
  saveExpenseBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },

  // Date Range Selector
  dateRangeSelector: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14, marginBottom: 12, borderWidth: 1, borderColor: '#d7e7fe' },
  dateRangeIcon: { fontSize: 18, marginRight: 10 },
  dateRangeText: { fontSize: 14, fontWeight: '600', color: '#0d1b2a', flex: 1 },
  dateRangeDropdown: { fontSize: 12, color: '#6b7f90' },

  // Date Picker Modal
  datePickerOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  datePickerModal: { backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, maxHeight: '70%' },
  datePickerHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  datePickerTitle: { fontSize: 18, fontWeight: '800', color: '#0d1b2a' },
  datePickerClose: { fontSize: 24, color: '#9aa8b4' },
  datePickerContent: { paddingHorizontal: 8, paddingVertical: 12, maxHeight: 300 },
  datePickerOption: { borderRadius: 12, borderWidth: 1, borderColor: '#d7e7fe', paddingVertical: 12, paddingHorizontal: 12, backgroundColor: '#fff', marginBottom: 8, alignItems: 'center' },
  datePickerOptionActive: { borderColor: '#1a7fc4', backgroundColor: '#e7f3ff' },
  datePickerOptionText: { fontSize: 13, fontWeight: '600', color: '#0d1b2a' },
  datePickerOptionTextActive: { color: '#1a7fc4', fontWeight: '700' },
  datePickerFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, borderTopWidth: 1, borderTopColor: '#eceff4' },
  datePickerCurrentMonth: { fontSize: 14, fontWeight: '700', color: '#1a7fc4' },

  // Expenses Tab
  tripExpenseCard: { backgroundColor: '#fff', borderRadius: 14, padding: 14, marginBottom: 12, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#eceff4' },
  tripDateBadge: { width: 50, height: 50, borderRadius: 10, backgroundColor: '#1a7fc4', alignItems: 'center', justifyContent: 'center' },
  tripDateDay: { fontSize: 16, fontWeight: '800', color: '#fff' },
  tripDateMonth: { fontSize: 10, fontWeight: '700', color: '#fff' },
  tripExpenseName: { fontSize: 13, fontWeight: '700', color: '#0d1b2a' },
  tripExpenseSub: { fontSize: 11, color: '#6b7f90', marginTop: 2 },
  tripExpenseAmount: { fontSize: 13, fontWeight: '700', color: '#ef4444', marginRight: 8 },
  tripExpandArrow: { fontSize: 16, color: '#6b7f90' },
  tripExpandedContent: { backgroundColor: '#f0f5ff', borderRadius: 0, paddingVertical: 14, paddingHorizontal: 14, marginBottom: 12, marginTop: -2 },
  expenseItemRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#d7e7fe' },
  expenseItemLeft: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  expenseItemIcon: { fontSize: 20, marginRight: 8 },
  expenseItemCategory: { fontSize: 12, fontWeight: '600', color: '#0d1b2a' },
  expenseItemNote: { fontSize: 10, color: '#6b7f90', marginTop: 2 },
  expenseItemAmount: { fontSize: 12, fontWeight: '700', color: '#ef4444' },
  noExpensesText: { fontSize: 12, color: '#9aa8b4', textAlign: 'center', paddingVertical: 12 },
  tripTotalsRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12, borderTopWidth: 1, borderTopColor: '#d7e7fe', marginTop: 8 },
  tripTotalItem: { flex: 1, alignItems: 'center' },
  tripTotalLabel: { fontSize: 10, fontWeight: '700', color: '#6b7f90', textTransform: 'uppercase' },
  tripTotalValue: { fontSize: 14, fontWeight: '800', color: '#1a7fc4', marginTop: 4 },
  addCostButton: { marginTop: 12, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1, borderColor: '#1a7fc4', alignItems: 'center' },
  addCostButtonText: { fontSize: 13, fontWeight: '600', color: '#1a7fc4' },

  // Add Expenses Modal - New Styles
  dateLabel: { fontSize: 11, fontWeight: '700', color: '#6b7f90', marginBottom: 8, textTransform: 'uppercase' },
  dateInputRow: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  dateInput: { flex: 1, backgroundColor: '#f5f7fa', borderRadius: 12, padding: 12, fontSize: 13, color: '#0d1b2a', borderWidth: 1, borderColor: '#e5eaef', justifyContent: 'center' },
  tripNameInput: { flex: 2, backgroundColor: '#f5f7fa', borderRadius: 12, padding: 12, fontSize: 13, color: '#0d1b2a', borderWidth: 1, borderColor: '#e5eaef' },
  addCostToListBtn: { backgroundColor: '#e7f3ff', borderRadius: 12, paddingVertical: 12, alignItems: 'center', marginBottom: 16, borderWidth: 1, borderColor: '#1a7fc4' },
  addCostToListBtnText: { color: '#1a7fc4', fontSize: 14, fontWeight: '600' },
  costItemsLabel: { fontSize: 11, fontWeight: '700', color: '#6b7f90', marginBottom: 8, textTransform: 'uppercase' },
  costItemsList: { marginBottom: 12, borderRadius: 8, borderWidth: 1, borderColor: '#e5eaef', backgroundColor: '#f5f7fa', padding: 8 },
  costItemRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, paddingHorizontal: 8, backgroundColor: '#fff', borderRadius: 8, marginBottom: 6 },
  costItemContent: { flex: 1 },
  costItemCategoryText: { fontSize: 12, fontWeight: '600', color: '#0d1b2a' },
  costItemNoteText: { fontSize: 10, color: '#6b7f90', marginTop: 2 },
  costItemAmountText: { fontSize: 12, fontWeight: '700', color: '#ef4444', marginHorizontal: 8 },
  costItemRemoveBtn: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#ef444420', alignItems: 'center', justifyContent: 'center' },
  costItemRemoveBtnText: { fontSize: 16, color: '#ef4444', fontWeight: '700' },
  noCostItemsText: { fontSize: 12, color: '#9aa8b4', textAlign: 'center', paddingVertical: 12, backgroundColor: '#f5f7fa', borderRadius: 8, marginBottom: 12 },
  saveAllExpensesBtn: { backgroundColor: '#1a7fc4', borderRadius: 12, paddingVertical: 14, alignItems: 'center', shadowColor: '#1a7fc4', shadowOpacity: 0.3, shadowRadius: 8, elevation: 4 },
  saveAllExpensesBtnDisabled: { backgroundColor: '#c5d9ed', opacity: 0.6 },
  saveAllExpensesBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },

  // Month Navigation
  monthNavContainer: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#eef5ff', borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12, borderWidth: 1, borderColor: '#d7e7fe' },
  monthNavButton: { width: 32, height: 32, borderRadius: 8, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#d7e7fe' },
  monthNavArrow: { fontSize: 16, fontWeight: '700', color: '#1a7fc4' },
  monthDisplay: { fontSize: 14, fontWeight: '700', color: '#1a7fc4', minWidth: 90, textAlign: 'center' },

  // Calendar Styles
  calendarCard: { backgroundColor: '#fff', borderRadius: 16, padding: 14, marginBottom: 20, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 8, elevation: 3 },
  calendarWeekDays: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 },
  calendarWeekDay: { fontSize: 12, fontWeight: '600', color: '#6b7f90', width: '14.28%', textAlign: 'center' },
  calendarGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  calendarDay: { width: '14.28%', aspectRatio: 1, justifyContent: 'center', alignItems: 'center', marginBottom: 8 },
  calendarDayWithExpense: { backgroundColor: '#eef5ff', borderRadius: 8 },
  calendarDayContent: { width: '85%', height: '85%', borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  calendarDayContentActive: { backgroundColor: '#1a7fc4' },
  calendarDayText: { fontSize: 13, fontWeight: '600', color: '#0d1b2a' },
  calendarDayTextActive: { color: '#fff', fontWeight: '700' },
});