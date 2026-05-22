/**
 * AquaTrade AI Price Prediction Component
 * React Native Component for Displaying AI-Powered Price Suggestions
 *
 * This component can be integrated into:
 * - FishermanHomeScreen (price recommendations)
 * - ListingScreen (price suggestions for new listings)
 * - MarketplaceScreen (market trends)
 */

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  ScrollView,
  Dimensions,
  Modal,
} from 'react-native';
import aiService from '../../services/aiService';

const { width } = Dimensions.get('window');

// ============================================================================
// PRICE PREDICTION CARD COMPONENT
// ============================================================================

export const PricePredictionCard = ({
  fishData,
  onPriceSelected,
  loading = false,
  error = null,
}) => {
  const [prediction, setPrediction] = useState(null);
  const [isLoading, setIsLoading] = useState(loading);
  const [errorMsg, setErrorMsg] = useState(error);

  useEffect(() => {
    if (fishData) {
      fetchPrediction();
    }
  }, [fishData]);

  const fetchPrediction = async () => {
    setIsLoading(true);
    setErrorMsg(null);

    try {
      const result = await aiService.predictPrice(fishData);

      if (result.success) {
        setPrediction(result);
      } else {
        setErrorMsg('Failed to get price prediction');
      }
    } catch (err) {
      setErrorMsg(err.message);
      console.error('Price prediction error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <Text style={styles.cardTitle}>💡 AI Price Suggestion</Text>
        <TouchableOpacity onPress={fetchPrediction} disabled={isLoading}>
          <Text style={styles.refreshBtn}>🔄</Text>
        </TouchableOpacity>
      </View>

      {isLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#1a7fc4" />
          <Text style={styles.loadingText}>Analyzing market data...</Text>
        </View>
      ) : errorMsg ? (
        <View style={styles.errorContainer}>
          <Text style={styles.errorText}>⚠️ {errorMsg}</Text>
          <TouchableOpacity
            style={styles.retryBtn}
            onPress={fetchPrediction}
          >
            <Text style={styles.retryBtnText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : prediction ? (
        <View style={styles.predictionContent}>
          <View style={styles.priceRow}>
            <Text style={styles.label}>Suggested Price:</Text>
            <Text style={styles.predictedPrice}>
              Rs. {prediction.predictedPrice.toFixed(2)}
            </Text>
          </View>

          <View style={styles.confidenceRow}>
            <Text style={styles.label}>Confidence:</Text>
            <View style={styles.confidenceBar}>
              <View
                style={[
                  styles.confidenceFill,
                  { width: `${prediction.confidence * 100}%` },
                ]}
              />
            </View>
            <Text style={styles.confidenceText}>
              {(prediction.confidence * 100).toFixed(0)}%
            </Text>
          </View>

          <View style={styles.detailsRow}>
            <Text style={styles.detailsText}>
              📍 {prediction.details.location} | 📦 {prediction.details.quantity} kg
            </Text>
          </View>

          <TouchableOpacity
            style={styles.useBtn}
            onPress={() => onPriceSelected?.(prediction.predictedPrice)}
          >
            <Text style={styles.useBtnText}>Use This Price</Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  );
};

// ============================================================================
// MARKET TRENDS COMPONENT
// ============================================================================

export const MarketTrendsWidget = ({ location }) => {
  const [trends, setTrends] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (location) {
      fetchTrends();
    }
  }, [location]);

  const fetchTrends = async () => {
    setIsLoading(true);
    setError(null);

    try {
      const result = await aiService.getMarketTrends(location, { days: 7 });

      if (result.success) {
        setTrends(result.analysis);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <View style={styles.trendsCard}>
      <Text style={styles.trendsTitle}>📊 Market Trends - {location}</Text>

      {isLoading ? (
        <ActivityIndicator size="small" color="#1a7fc4" style={{ marginVertical: 10 }} />
      ) : error ? (
        <Text style={styles.errorText}>{error}</Text>
      ) : trends ? (
        <View style={styles.trendsContent}>
          <TrendRow
            icon="📈"
            label="Price Trend"
            value={trends.price_trend}
            color={trends.price_trend === 'upward' ? '#17a97a' : '#f59e0b'}
          />
          <TrendRow
            icon="🔥"
            label="Demand"
            value={trends.demand_trend}
            color={trends.demand_trend === 'increasing' ? '#ef4444' : '#84cc16'}
          />
          <TrendRow
            icon="📉"
            label="Volatility"
            value={trends.volatility}
            color={trends.volatility === 'low' ? '#17a97a' : '#ef4444'}
          />
        </View>
      ) : null}
    </View>
  );
};

const TrendRow = ({ icon, label, value, color }) => (
  <View style={styles.trendRow}>
    <Text style={styles.trendIcon}>{icon}</Text>
    <View style={{ flex: 1 }}>
      <Text style={styles.trendLabel}>{label}</Text>
      <Text style={[styles.trendValue, { color }]}>{value}</Text>
    </View>
  </View>
);

// ============================================================================
// PRICE COMPARISON COMPONENT
// ============================================================================

export const PriceComparisonView = ({ fishType, quantity }) => {
  const [comparison, setComparison] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (fishType && quantity) {
      fetchComparison();
    }
  }, [fishType, quantity]);

  const fetchComparison = async () => {
    setIsLoading(true);
    setError(null);

    try {
      const result = await aiService.getPriceComparison(fishType, quantity);

      if (result.success) {
        setComparison(result);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#1a7fc4" />
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.centerContainer}>
        <Text style={styles.errorText}>{error}</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.comparisonContainer}>
      <Text style={styles.comparisonTitle}>
        Price Comparison: {fishType}
      </Text>

      {comparison && (
        <>
          <View style={styles.bestPriceCard}>
            <Text style={styles.bestPriceLabel}>Best Price</Text>
            <Text style={styles.bestPriceValue}>
              Rs. {comparison.bestPrice.toFixed(2)}
            </Text>
            <Text style={styles.bestPriceLocation}>📍 {comparison.bestLocation}</Text>
          </View>

          <Text style={styles.locationListTitle}>All Locations</Text>
          {Object.entries(comparison.locations).map(([location, price]) => (
            <LocationPriceRow
              key={location}
              location={location}
              price={price}
              isBest={location === comparison.bestLocation}
            />
          ))}
        </>
      )}
    </ScrollView>
  );
};

const LocationPriceRow = ({ location, price, isBest }) => (
  <View
    style={[
      styles.locationRow,
      isBest && styles.locationRowBest,
    ]}
  >
    <Text style={styles.locationName}>{location}</Text>
    <View style={styles.priceDisplay}>
      <Text style={[styles.locationPrice, isBest && styles.bestPrice]}>
        Rs. {price.toFixed(2)}
      </Text>
      {isBest && <Text style={styles.bestBadge}>⭐ Best</Text>}
    </View>
  </View>
);

// ============================================================================
// AI INSIGHTS MODAL
// ============================================================================

export const AIInsightsModal = ({ visible, onClose, fishData }) => {
  const [prediction, setPrediction] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (visible && fishData) {
      fetchInsights();
    }
  }, [visible, fishData]);

  const fetchInsights = async () => {
    setIsLoading(true);

    try {
      const result = await aiService.predictPrice(fishData);

      if (result.success) {
        setPrediction(result);
      }
    } catch (err) {
      console.error('Insights error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide">
      <View style={styles.modalOverlay}>
        <View style={styles.modalContent}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>🤖 AI Price Insights</Text>
            <TouchableOpacity onPress={onClose}>
              <Text style={styles.closeBtn}>✕</Text>
            </TouchableOpacity>
          </View>

          {isLoading ? (
            <View style={styles.centerContainer}>
              <ActivityIndicator size="large" color="#1a7fc4" />
              <Text style={styles.loadingText}>Generating insights...</Text>
            </View>
          ) : prediction ? (
            <ScrollView style={styles.insightsScroll}>
              <View style={styles.insightBox}>
                <Text style={styles.insightLabel}>Predicted Market Price</Text>
                <Text style={styles.insightPrice}>
                  Rs. {prediction.predictedPrice.toFixed(2)}
                </Text>
              </View>

              <View style={styles.insightBox}>
                <Text style={styles.insightLabel}>Recommendation</Text>
                <Text style={styles.insightText}>
                  Based on current market conditions, demand level, weather, and
                  historical data, this is the optimal price point for maximizing
                  sales while maintaining fair market value.
                </Text>
              </View>

              <View style={styles.insightBox}>
                <Text style={styles.insightLabel}>Market Factors</Text>
                <View style={styles.factorRow}>
                  <Text style={styles.factorLabel}>• Location:</Text>
                  <Text style={styles.factorValue}>{fishData.location}</Text>
                </View>
                <View style={styles.factorRow}>
                  <Text style={styles.factorLabel}>• Demand:</Text>
                  <Text style={styles.factorValue}>{fishData.demand_level}</Text>
                </View>
                <View style={styles.factorRow}>
                  <Text style={styles.factorLabel}>• Temperature:</Text>
                  <Text style={styles.factorValue}>{fishData.temperature}°C</Text>
                </View>
              </View>

              <TouchableOpacity style={styles.modalCloseBtn} onPress={onClose}>
                <Text style={styles.modalCloseBtnText}>Got it</Text>
              </TouchableOpacity>
            </ScrollView>
          ) : null}
        </View>
      </View>
    </Modal>
  );
};

// ============================================================================
// STYLES
// ============================================================================

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginVertical: 8,
    marginHorizontal: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },

  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },

  cardTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1a1a1a',
  },

  refreshBtn: {
    fontSize: 20,
    opacity: 0.7,
  },

  loadingContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 24,
  },

  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: '#666',
  },

  errorContainer: {
    paddingVertical: 16,
    alignItems: 'center',
  },

  errorText: {
    color: '#ef4444',
    fontSize: 14,
    marginBottom: 12,
    textAlign: 'center',
  },

  retryBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: '#1a7fc4',
    borderRadius: 6,
  },

  retryBtnText: {
    color: '#fff',
    fontWeight: '600',
  },

  predictionContent: {
    marginTop: 12,
  },

  priceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },

  label: {
    fontSize: 14,
    color: '#666',
    fontWeight: '500',
  },

  predictedPrice: {
    fontSize: 24,
    fontWeight: '700',
    color: '#17a97a',
  },

  confidenceRow: {
    marginBottom: 12,
  },

  confidenceBar: {
    height: 8,
    backgroundColor: '#e5e7eb',
    borderRadius: 4,
    marginVertical: 8,
    overflow: 'hidden',
  },

  confidenceFill: {
    height: '100%',
    backgroundColor: '#1a7fc4',
    borderRadius: 4,
  },

  confidenceText: {
    fontSize: 12,
    color: '#999',
    textAlign: 'right',
  },

  detailsRow: {
    marginBottom: 12,
  },

  detailsText: {
    fontSize: 13,
    color: '#666',
  },

  useBtn: {
    backgroundColor: '#1a7fc4',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 8,
  },

  useBtnText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 14,
  },

  trendsCard: {
    backgroundColor: '#f0f9ff',
    borderRadius: 12,
    padding: 16,
    marginVertical: 8,
    marginHorizontal: 12,
  },

  trendsTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1a1a1a',
    marginBottom: 12,
  },

  trendsContent: {
    marginTop: 8,
  },

  trendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },

  trendIcon: {
    fontSize: 18,
    marginRight: 12,
  },

  trendLabel: {
    fontSize: 13,
    color: '#666',
    marginBottom: 4,
  },

  trendValue: {
    fontSize: 14,
    fontWeight: '600',
    textTransform: 'capitalize',
  },

  comparisonContainer: {
    flex: 1,
    paddingHorizontal: 12,
    paddingTop: 12,
  },

  comparisonTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1a1a1a',
    marginBottom: 16,
  },

  bestPriceCard: {
    backgroundColor: '#fef3c7',
    borderLeftWidth: 4,
    borderLeftColor: '#f59e0b',
    padding: 16,
    borderRadius: 8,
    marginBottom: 16,
  },

  bestPriceLabel: {
    fontSize: 12,
    color: '#92400e',
    fontWeight: '600',
    textTransform: 'uppercase',
  },

  bestPriceValue: {
    fontSize: 32,
    fontWeight: '700',
    color: '#f59e0b',
    marginVertical: 8,
  },

  bestPriceLocation: {
    fontSize: 14,
    color: '#b45309',
    fontWeight: '600',
  },

  locationListTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#666',
    marginBottom: 8,
    marginTop: 16,
  },

  locationRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginBottom: 8,
    backgroundColor: '#f9fafb',
    borderRadius: 8,
  },

  locationRowBest: {
    backgroundColor: '#f0fdf4',
    borderLeftWidth: 4,
    borderLeftColor: '#17a97a',
  },

  locationName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1a1a1a',
  },

  priceDisplay: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  locationPrice: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1a1a1a',
  },

  bestPrice: {
    color: '#17a97a',
  },

  bestBadge: {
    marginLeft: 8,
    fontSize: 12,
    color: '#17a97a',
    fontWeight: '600',
  },

  centerContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
  },

  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },

  modalContent: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingBottom: 20,
    maxHeight: '90%',
  },

  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },

  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1a1a1a',
  },

  closeBtn: {
    fontSize: 24,
    color: '#999',
  },

  insightsScroll: {
    paddingHorizontal: 16,
    paddingVertical: 16,
  },

  insightBox: {
    backgroundColor: '#f9fafb',
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
  },

  insightLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#666',
    textTransform: 'uppercase',
    marginBottom: 8,
  },

  insightPrice: {
    fontSize: 28,
    fontWeight: '700',
    color: '#17a97a',
  },

  insightText: {
    fontSize: 14,
    color: '#666',
    lineHeight: 20,
  },

  factorRow: {
    flexDirection: 'row',
    marginVertical: 6,
  },

  factorLabel: {
    fontSize: 13,
    color: '#666',
    fontWeight: '500',
    marginRight: 8,
  },

  factorValue: {
    fontSize: 13,
    color: '#1a1a1a',
    fontWeight: '600',
    flex: 1,
  },

  modalCloseBtn: {
    backgroundColor: '#1a7fc4',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 16,
  },

  modalCloseBtnText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 14,
  },
});

export default {
  PricePredictionCard,
  MarketTrendsWidget,
  PriceComparisonView,
  AIInsightsModal,
};
