import React, { useState } from 'react';
import {
  View,
  Text,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  Image,
  Alert,
  StyleSheet,
  Linking,
  StatusBar,
  TextInput,
} from 'react-native';
import API_CONFIG from '../config';
import { Colors, FontFamily, Radius, Spacing } from '../theme/colors';

const API_URL = API_CONFIG.BASE_URL;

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

export default function ProductDetailScreen({ route, navigation }) {
  const { item } = route.params;
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [quantityInput, setQuantityInput] = useState('1');

  const freshness = freshnessMap[item.available_from] || freshnessMap.now;
  const quality = qualityStyles[item.quality_grade] || qualityStyles.B;

  // Calculate total price based on quantity input
  const unitPrice = parseFloat(item.unit_price) || 0;
  const quantity = parseFloat(quantityInput) || 0;
  const totalPrice = (unitPrice * quantity).toFixed(2);

  const handleCallSeller = (phoneNumber) => {
    if (phoneNumber) {
      Linking.openURL(`tel:${phoneNumber}`);
    } else {
      Alert.alert('Contact info', 'Seller phone number not available');
    }
  };

  const handleOrderPress = () => {
    navigation.navigate('Chat', {
      otherId: item.fisherman_id,
      otherName: item.fisherman_name,
      listing: item,
      currentUser: route.params?.user || null,
    });
  };

  return (
    <>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />
      <SafeAreaView style={styles.safe}>
      <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
        {/* Product Image with Header Overlay */}
        <View style={styles.imageContainer}>
          {/* Header with Back, Heart, Share */}
          <View style={styles.headerTop}>
            <TouchableOpacity 
              onPress={() => navigation.goBack()}
              style={styles.backBtn}
            >
              <Text style={styles.backBtnText}>←</Text>
            </TouchableOpacity>
            <View style={styles.headerActions}>
              <TouchableOpacity style={styles.headerIcon}>
                <Text style={styles.headerIconText}>♡</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.headerIcon}>
                <Text style={styles.headerIconText}>↗</Text>
              </TouchableOpacity>
            </View>
          </View>
          {item.image_url ? (
            <Image 
              source={{ uri: `${API_URL}${item.image_url}` }} 
              style={styles.productImage}
            />
          ) : (
            <View style={styles.imagePlaceholder}>
              <Text style={styles.imagePlaceholderEmoji}>{getFishEmoji(item.fish_type)}</Text>
            </View>
          )}
          {/* Image Counter */}
        </View>

        {/* Product Info Section */}
        <View style={styles.productInfoSection}>
          {/* Quality Badge */}
          <View style={[styles.qualityBadgeDetail, { backgroundColor: quality.bg }]}>
            <Text style={[styles.qualityBadgeText, { color: quality.color }]}>
              {quality.label}
            </Text>
          </View>

          {/* Product Name */}
          <Text style={styles.productName}>{item.fish_type}</Text>

          {/* Seller Info */}
          <View style={styles.sellerInfoRow}>
            <Text style={styles.sellerName}>{item.fisherman_name}</Text>
          </View>

          {/* Key Stats Row */}
          <View style={styles.statsRow}>
            <View style={styles.statItem}>
              <Text style={styles.statIcon}>⚖️</Text>
              <Text style={styles.statLabel}>Weight</Text>
              <Text style={styles.statValue}>{item.quantity_kg} kg</Text>
            </View>
            <View style={styles.statItem}>
              <Text style={styles.statIcon}>📊</Text>
              <Text style={styles.statLabel}>Bids</Text>
              <Text style={styles.statValue}>{item.bids_count || 0}</Text>
            </View>
            <View style={styles.statItem}>
              <Text style={styles.statIcon}>⏱️</Text>
              <Text style={styles.statLabel}>Time Left</Text>
              <Text style={styles.statValue}>{item.expires_in}h</Text>
            </View>
          </View>

          {/* Quantity Input Section */}
          <View style={styles.quantitySection}>
            <Text style={styles.quantityLabel}>How much do you need?</Text>
            <View style={styles.quantityInputRow}>
              <TextInput
                style={styles.quantityInput}
                placeholder="Enter quantity"
                placeholderTextColor={Colors.textDim}
                keyboardType="decimal-pad"
                value={quantityInput}
                onChangeText={setQuantityInput}
              />
              <Text style={styles.quantityUnit}>kg</Text>
            </View>
          </View>

          {/* Price Section */}
          <View style={styles.priceRow}>
            <View style={styles.priceItem}>
              <Text style={styles.priceLabel}>Price per kg</Text>
              <Text style={styles.priceValue}>Rs {unitPrice ? unitPrice.toLocaleString('en-IN', { maximumFractionDigits: 0 }) : 'N/A'}/1kg</Text>
            </View>
            <View style={styles.priceItem}>
              <Text style={styles.priceLabel}>Total ({quantityInput} kg)</Text>
              <Text style={[styles.priceValue, { color: Colors.green }]}>Rs {totalPrice ? parseFloat(totalPrice).toLocaleString('en-IN', { maximumFractionDigits: 0 }) : 'N/A'}</Text>
            </View>
          </View>

          {/* Product Details */}
          <View style={styles.productDetailsSection}>
            <Text style={styles.productDetailsTitle}>Product Details</Text>
            <Text style={styles.productDetailsText}>
              Fresh water prawns from Chilaw lagoon. Perfect quality, hygienically packed.
            </Text>
            <TouchableOpacity>
              <Text style={styles.readMoreLink}>Read more</Text>
            </TouchableOpacity>
          </View>

          {/* Action Buttons */}
          <View style={styles.actionButtonsRow}>
            <TouchableOpacity
              style={styles.chatButton}
              onPress={() => navigation.navigate('Chat', { otherId: item.fisherman_id, otherName: item.fisherman_name, listing: item, currentUser: route.params?.user || null })}
            >
              <Text style={styles.chatButtonText}>💬 Chat Seller</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.viewMoreButton}>
              <Text style={styles.viewMoreButtonText}>▼ View More</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Details Grid Section */}
        <View style={styles.detailsGridSection}>
          <View style={styles.infoCardGrid}>
            <View style={styles.infoCard}>
              <Text style={styles.infoCardIcon}>⚖️</Text>
              <Text style={styles.infoCardLabel}>Weight</Text>
              <Text style={styles.infoCardValue}>{item.quantity_kg} kg</Text>
            </View>
            <View style={styles.infoCard}>
              <Text style={styles.infoCardIcon}>👑</Text>
              <Text style={styles.infoCardLabel}>Grade</Text>
              <Text style={[styles.infoCardValue, { color: quality.color }]}>{quality.label}</Text>
            </View>

            <View style={styles.infoCard}>
              <Text style={styles.infoCardIcon}>🚚</Text>
              <Text style={styles.infoCardLabel}>Delivery</Text>
              <Text style={styles.infoCardValue}>
                {item.delivery_method === 'pickup' && 'Pickup only'}
                {item.delivery_method === 'delivery' && 'Delivery only'}
                {item.delivery_method === 'both' && 'Pickup or Delivery'}
              </Text>
            </View>
            <View style={styles.infoCard}>
              <Text style={styles.infoCardIcon}>📍</Text>
              <Text style={styles.infoCardLabel}>Location</Text>
              <Text style={styles.infoCardValue}>{item.pickup_location || item.catch_zone}</Text>
            </View>

            <View style={styles.infoCard}>
              <Text style={styles.infoCardIcon}>⏰</Text>
              <Text style={styles.infoCardLabel}>Available</Text>
              <Text style={[styles.infoCardValue, { color: Colors.green }]}>
                {freshness.label.split('—')[0]}
              </Text>
            </View>
            <View style={styles.infoCard}>
              <Text style={styles.infoCardIcon}>⏳</Text>
              <Text style={styles.infoCardLabel}>Expires</Text>
              <Text style={styles.infoCardValue}>{item.expires_in}h</Text>
            </View>
          </View>
        </View>

        {/* Seller Contact Section */}
        <View style={styles.sellerContactSection}>
          <Text style={styles.sellerContactLabel}>Seller Contact</Text>
          <View style={styles.contactRow}>
            <Text style={styles.contactPhone}>📞 {item.fisherman_mobile || 'N/A'}</Text>
            <TouchableOpacity
              style={styles.callButton}
              onPress={() => handleCallSeller(item.fisherman_mobile)}
            >
              <Text style={styles.callButtonText}>📲 Call Now</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Trust Badges */}
        <View style={styles.trustBadgesRow}>
          <View style={styles.trustBadge}>
            <Text style={styles.trustBadgeIcon}>💧</Text>
            <Text style={styles.trustBadgeLabel}>Fresh & Clean</Text>
          </View>
          <View style={styles.trustBadge}>
            <Text style={styles.trustBadgeIcon}>✓</Text>
            <Text style={styles.trustBadgeLabel}>Hygienic</Text>
          </View>
          <View style={styles.trustBadge}>
            <Text style={styles.trustBadgeIcon}>👑</Text>
            <Text style={styles.trustBadgeLabel}>Best Quality</Text>
          </View>
        </View>

        {/* Order Button */}
        <TouchableOpacity 
          style={styles.orderButton}
          onPress={handleOrderPress}
        >
          <Text style={styles.orderButtonText}>🛒 Order Now</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
    </>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: Colors.bgSecondary,
    paddingTop: 0,
  },
  container: {
    flex: 1,
  },
  contentContainer: {
    paddingBottom: 40,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    paddingTop: Spacing.sm,
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    backgroundColor: 'transparent',
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.3)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  backBtnText: {
    fontSize: 20,
    color: Colors.white,
    fontWeight: '600',
  },
  headerActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  headerIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.3)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerIconText: {
    fontSize: 18,
    color: Colors.white,
  },
  imageContainer: {
    width: '100%',
    height: 300,
    backgroundColor: Colors.bgPrimary,
    position: 'relative',
    marginBottom: Spacing.lg,
  },
  productImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  imagePlaceholder: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.blueLight,
  },
  imagePlaceholderEmoji: {
    fontSize: 80,
  },
  /* imageCounter removed - no longer displayed */
  productInfoSection: {
    paddingHorizontal: Spacing.lg,
  },
  qualityBadgeDetail: {
    alignSelf: 'flex-start',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.lg,
    marginBottom: Spacing.md,
  },
  qualityBadgeText: {
    fontSize: 12,
    fontWeight: '600',
    fontFamily: FontFamily.bodyMedium,
  },
  productName: {
    fontSize: 28,
    fontWeight: '800',
    color: Colors.textPrimary,
    fontFamily: FontFamily.heading,
    marginBottom: Spacing.sm,
  },
  sellerInfoRow: {
    marginBottom: Spacing.lg,
    paddingBottom: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  sellerName: {
    fontSize: 13,
    color: Colors.textSecondary,
    fontFamily: FontFamily.body,
    marginBottom: Spacing.xs,
  },
  sellerMeta: {
    fontSize: 13,
    color: Colors.textDim,
    fontFamily: FontFamily.body,
    backgroundColor: 'transparent',
    paddingHorizontal: 0,
    paddingVertical: 0,
    borderWidth: 0,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: Spacing.lg,
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
  },
  statIcon: {
    fontSize: 20,
    marginBottom: Spacing.xs,
  },
  statLabel: {
    fontSize: 11,
    color: Colors.textDim,
    fontFamily: FontFamily.body,
    marginBottom: Spacing.xs,
  },
  statValue: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textPrimary,
    fontFamily: FontFamily.bodyMedium,
  },
  quantitySection: {
    marginBottom: Spacing.lg,
    paddingVertical: Spacing.md,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderTopColor: Colors.border,
    borderBottomColor: Colors.border,
  },
  quantityLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textPrimary,
    fontFamily: FontFamily.bodyMedium,
    marginBottom: Spacing.sm,
  },
  quantityInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  quantityInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.lg,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    fontFamily: FontFamily.body,
    fontSize: 16,
    color: Colors.textPrimary,
  },
  quantityUnit: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textSecondary,
    fontFamily: FontFamily.bodyMedium,
    paddingHorizontal: Spacing.md,
  },
  priceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: Spacing.lg,
    paddingVertical: Spacing.md,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderTopColor: Colors.border,
    borderBottomColor: Colors.border,
  },
  priceItem: {
    flex: 1,
  },
  priceLabel: {
    fontSize: 12,
    color: Colors.textDim,
    fontFamily: FontFamily.body,
    marginBottom: Spacing.xs,
  },
  priceValue: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.green,
    fontFamily: FontFamily.heading,
  },
  productDetailsSection: {
    marginBottom: Spacing.lg,
  },
  productDetailsTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
    fontFamily: FontFamily.heading,
    marginBottom: Spacing.sm,
  },
  productDetailsText: {
    fontSize: 13,
    color: Colors.textSecondary,
    fontFamily: FontFamily.body,
    lineHeight: 20,
    marginBottom: Spacing.sm,
  },
  readMoreLink: {
    fontSize: 13,
    color: Colors.blue,
    fontFamily: FontFamily.bodyMedium,
    fontWeight: '600',
  },
  actionButtonsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginBottom: Spacing.lg,
  },
  chatButton: {
    flex: 1,
    backgroundColor: Colors.white,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingVertical: Spacing.md,
    alignItems: 'center',
  },
  chatButtonText: {
    color: Colors.textPrimary,
    fontFamily: FontFamily.bodyMedium,
    fontSize: 13,
    fontWeight: '600',
  },
  viewMoreButton: {
    flex: 1,
    backgroundColor: Colors.blue,
    borderRadius: Radius.lg,
    paddingVertical: Spacing.md,
    alignItems: 'center',
  },
  viewMoreButtonText: {
    color: Colors.white,
    fontFamily: FontFamily.bodyMedium,
    fontSize: 13,
    fontWeight: '600',
  },
  detailsGridSection: {
    paddingHorizontal: Spacing.lg,
    marginTop: Spacing.lg,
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
  sellerContactSection: {
    backgroundColor: Colors.bgPrimary,
    borderRadius: Radius.lg,
    padding: Spacing.md,
    marginHorizontal: Spacing.lg,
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
  trustBadgesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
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
  orderButton: {
    backgroundColor: Colors.blue,
    borderRadius: Radius.lg,
    marginHorizontal: Spacing.lg,
    paddingHorizontal: Spacing.lg,
    paddingVertical: 16,
    alignItems: 'center',
    marginBottom: Spacing.lg,
  },
  orderButtonText: {
    color: Colors.white,
    fontFamily: FontFamily.bodyMedium,
    fontSize: 15,
    fontWeight: '700',
  },
});
