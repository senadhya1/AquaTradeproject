/**
 * AquaTrade AI Price Forecast Screen
 * Dedicated interface for fish catch details and AI price prediction
 */

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  StatusBar,
  ScrollView,
  Modal,
  TextInput,
  ActivityIndicator,
  Alert,
  Dimensions,
} from 'react-native';
import aiService from '../services/aiService';
import API_CONFIG from '../config';

const { width } = Dimensions.get('window');
const IS_NARROW = width < 900;

// ============================================================================
// MAIN AI FORECAST SCREEN
// ============================================================================

export default function AIForecastScreen({ route, navigation }) {
  const user = route?.params?.user || null;
  
  // Form state
  const [fishData, setFishData] = useState({
    fish_type: '',
    quantity: '',
    demand_level: 'Medium',
    location: user?.zone || '',
    temperature: '',
    humidity: '',
    price_history_avg: '',
    season: aiService.getCurrentSeason(),
  });

  // UI State
  const [prediction, setPrediction] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [showWeatherModal, setShowWeatherModal] = useState(false);
  const [showMarketInsights, setShowMarketInsights] = useState(false);
  const [loadingWeather, setLoadingWeather] = useState(true);

  // Load current weather on component mount
  useEffect(() => {
    const loadCurrentWeather = async () => {
      try {
        setLoadingWeather(true);
        // Set default values immediately without requiring location permissions
        setFishData((prev) => ({
          ...prev,
          temperature: '28',
          humidity: '75',
        }));
      } catch (err) {
        console.warn('Error setting weather:', err.message);
      } finally {
        setLoadingWeather(false);
      }
    };
    
    loadCurrentWeather();
  }, []);

  // Handle form input changes
  const handleInputChange = (field, value) => {
    setFishData((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  // Validate form
  const validateForm = () => {
    if (!fishData.fish_type || fishData.fish_type.trim() === '') {
      setError('Please enter a fish type');
      return false;
    }
    if (!fishData.quantity || parseFloat(fishData.quantity) <= 0) {
      setError('Please enter a valid quantity');
      return false;
    }
    if (!fishData.temperature || parseFloat(fishData.temperature) < 0) {
      setError('Please enter a valid temperature');
      return false;
    }
    if (!fishData.humidity || parseFloat(fishData.humidity) < 0 || parseFloat(fishData.humidity) > 100) {
      setError('Please enter humidity between 0 and 100');
      return false;
    }
    if (!fishData.price_history_avg || parseFloat(fishData.price_history_avg) < 0) {
      setError('Please enter a valid price history average');
      return false;
    }
    return true;
  };

  // Get AI price prediction
  const handlePredictPrice = async () => {
    setError(null);
    
    if (!validateForm()) {
      return;
    }

    setIsLoading(true);

    try {
      const result = await aiService.predictPrice(fishData);

      // Debug: log full result for troubleshooting
      console.log('AI predictPrice result:', result);

      if (result.success) {
        setPrediction(result);
        setShowMarketInsights(true);
      } else {
        setError('Failed to get price prediction. Please try again.');
      }
    } catch (err) {
      setError(err.message || 'An error occurred while predicting price');
      console.error('Prediction error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  // Use predicted price (navigate back with price)
  const handleUsePredictedPrice = () => {
    if (prediction) {
      navigation.goBack();
      // Pass the predicted price back to parent screen if callback exists
      route?.params?.onPriceSelected?.(prediction.predictedPrice);
    }
  };

  const demandLevels = ['Low', 'Medium', 'High', 'Very High'];
  const locations = ['Chilaw', 'Negombo', 'Colombo', 'Galle', 'Matara', 'Trincomalee', 'Jaffna', 'Batticaloa', 'Mirissa', 'Marawila', 'Hiriketiya', 'Kalutara'];

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" backgroundColor="#f0f4f8" />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
        >
          <Text style={styles.backButtonText}>←</Text>
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>AI Price Forecast</Text>
          <Text style={styles.headerSubtitle}>Smart fish catch pricing</Text>
        </View>
      </View>

      <ScrollView
        style={styles.scrollContainer}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {/* Main Container */}
        <View style={[styles.mainContainer, IS_NARROW && styles.mainContainerNarrow]}>
          {/* Left Column: Fish Catch Details */}
          <View style={[styles.detailsSection, IS_NARROW && styles.sectionFullWidth]}>
            <Text style={styles.sectionTitle}>Fish Catch Details</Text>

            {/* Fish Type */}
            <View style={styles.formGroup}>
              <Text style={styles.label}>Fish Type</Text>
              <TextInput
                style={styles.input}
                placeholder="Enter fish type (e.g., Tuna, Seer, Mullet)"
                value={fishData.fish_type}
                onChangeText={(value) => handleInputChange('fish_type', value)}
                placeholderTextColor="#bbb"
              />
            </View>

            {/* Quantity */}
            <View style={styles.formGroup}>
              <Text style={styles.label}>Quantity (KG)</Text>
              <TextInput
                style={styles.input}
                placeholder="Enter quantity"
                keyboardType="decimal-pad"
                value={fishData.quantity}
                onChangeText={(value) => handleInputChange('quantity', value)}
                placeholderTextColor="#bbb"
              />
            </View>

            {/* Demand Level */}
            <View style={styles.formGroup}>
              <Text style={styles.label}>Demand Level</Text>
              <View style={styles.pickerContainer}>
                <Text style={styles.pickerValue}>{fishData.demand_level}</Text>
              </View>
              <View style={styles.optionsList}>
                {demandLevels.map((level) => (
                  <TouchableOpacity
                    key={level}
                    style={[
                      styles.optionItem,
                      fishData.demand_level === level && styles.optionItemSelected,
                    ]}
                    onPress={() => handleInputChange('demand_level', level)}
                  >
                    <Text
                      style={[
                        styles.optionText,
                        fishData.demand_level === level && styles.optionTextSelected,
                      ]}
                    >
                      {level}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* Location */}
            <View style={styles.formGroup}>
              <Text style={styles.label}>Location</Text>
              <TextInput
                style={styles.input}
                placeholder="Enter location (e.g., Chilaw, Negombo)"
                value={fishData.location}
                onChangeText={(value) => handleInputChange('location', value)}
                placeholderTextColor="#bbb"
              />
              <Text style={{ fontSize: 11, color: '#999', marginTop: 4 }}>
                Suggestions: {locations.slice(0, 6).join(', ')}
              </Text>
            </View>

            {/* Weather Condition */}
            <View style={styles.formGroup}>
              <View style={styles.labelRow}>
                <Text style={styles.label}>Weather Condition</Text>
                <TouchableOpacity
                  style={styles.weatherButton}
                  onPress={() => setShowWeatherModal(true)}
                >
                  <Text style={styles.weatherButtonText}>🌡️ Set Weather</Text>
                </TouchableOpacity>
              </View>
              <View style={styles.weatherDisplay}>
                <View style={styles.weatherItem}>
                  <Text style={styles.weatherLabel}>Temperature</Text>
                  <Text style={styles.weatherValue}>
                    {fishData.temperature || '—'}°C
                  </Text>
                </View>
                <View style={styles.weatherItem}>
                  <Text style={styles.weatherLabel}>Humidity</Text>
                  <Text style={styles.weatherValue}>
                    {fishData.humidity || '—'}%
                  </Text>
                </View>
              </View>
            </View>

            {/* Price History */}
            <View style={styles.formGroup}>
              <Text style={styles.label}>Avg Price (for last 5 days) LKR/1KG</Text>
              <TextInput
                style={styles.input}
                placeholder="Enter average price"
                keyboardType="decimal-pad"
                value={fishData.price_history_avg}
                onChangeText={(value) => handleInputChange('price_history_avg', value)}
                placeholderTextColor="#bbb"
              />
            </View>

            {/* Error Message */}
            {error && (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>⚠️ {error}</Text>
              </View>
            )}

            {/* Predict Button */}
            <TouchableOpacity
              style={[styles.predictButton, isLoading && styles.predictButtonDisabled]}
              onPress={handlePredictPrice}
              disabled={isLoading}
            >
              {isLoading ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Text style={styles.predictButtonText}>🔮 Predict Market Price</Text>
              )}
            </TouchableOpacity>
          </View>

          {/* Right Column: AI Price Prediction */}
          {prediction && (
            <View style={[styles.predictionSection, IS_NARROW && styles.sectionFullWidth]}>
              <Text style={styles.sectionTitle}>AI Price Prediction</Text>

              {/* Data Source Badge */}
              {prediction.data_source && (
                <View style={styles.dataSourceBadge}>
                  <Text style={styles.dataSourceText}>
                    📊 Source: {prediction.data_source === 'historical_enriched' ? 'Historical Analysis' : 
                               prediction.data_source === 'regional_average' ? 'Regional Average' :
                               prediction.data_source === 'historical_fallback' ? 'Historical Fallback' :
                               'AI Model'}
                  </Text>
                </View>
              )}

              {/* Price Card */}
              <View style={styles.priceCard}>
                <Text style={styles.priceCardLabel}>Suggested Selling Price</Text>
                {(() => {
                  const raw = prediction || {};
                  const perKg = Number(raw.predicted_price_per_kg ?? raw.predicted_price ?? 0);
                  const total = Number(raw.predicted_price_total ?? (perKg * (Number(fishData.quantity) || 1)));

                  return (
                    <>
                      <Text style={styles.priceCardValue}>Rs. {perKg.toFixed(2)}/kg</Text>
                      {Number(fishData.quantity) > 1 && (
                        <Text style={[styles.priceCardSubtitle, { marginTop: 6, fontWeight: '700' }]}>
                          Total: Rs. {total.toFixed(2)}
                        </Text>
                      )}
                    </>
                  );
                })()}
                <Text style={styles.priceCardSubtitle}>
                  Based on historical analysis, demand, and market trends
                </Text>
              </View>

              {/* Confidence */}
              <View style={styles.confidenceBox}>
                <Text style={styles.confidenceLabel}>Prediction Confidence</Text>
                <View style={styles.confidenceBar}>
                  <View
                    style={[
                      styles.confidenceFill,
                      { width: `${((prediction.confidence || 0) * 100)}%` },
                    ]}
                  />
                </View>
                <Text style={styles.confidenceText}>
                  {(((prediction.confidence || 0) * 100)).toFixed(0)}% Confidence
                </Text>
              </View>

              {/* Historical Statistics */}
              {prediction.historical_stats && prediction.historical_stats.transaction_count > 0 && (
                <View style={styles.historicalStatsBox}>
                  <Text style={styles.historicalStatsTitle}>📈 Historical Market Analysis</Text>
                  
                  <View style={styles.statsGrid}>
                    <View style={styles.statItem}>
                      <Text style={styles.statLabel}>Avg Price</Text>
                      <Text style={styles.statValue}>
                        Rs. {prediction.historical_stats.mean_price ? 
                          prediction.historical_stats.mean_price.toFixed(0) : '—'}
                      </Text>
                    </View>
                    
                    <View style={styles.statItem}>
                      <Text style={styles.statLabel}>Min Price</Text>
                      <Text style={styles.statValue}>
                        Rs. {prediction.historical_stats.min_price ? 
                          prediction.historical_stats.min_price.toFixed(0) : '—'}
                      </Text>
                    </View>
                    
                    <View style={styles.statItem}>
                      <Text style={styles.statLabel}>Max Price</Text>
                      <Text style={styles.statValue}>
                        Rs. {prediction.historical_stats.max_price ? 
                          prediction.historical_stats.max_price.toFixed(0) : '—'}
                      </Text>
                    </View>
                    
                    <View style={styles.statItem}>
                      <Text style={styles.statLabel}>Data Points</Text>
                      <Text style={styles.statValue}>
                        {prediction.historical_stats.transaction_count}
                      </Text>
                    </View>
                  </View>
                  
                  <Text style={styles.analysisNote}>
                    {prediction.historical_stats.transaction_count > 10 
                      ? '✓ Strong historical data - high confidence prediction'
                      : prediction.historical_stats.transaction_count > 3
                      ? '◐ Moderate historical data - fair confidence prediction'
                      : '◐ Limited historical data - use with caution'}
                  </Text>
                </View>
              )}

              {/* Market Insights Section */}
              <View style={styles.insightsBox}>
                <Text style={styles.insightsTitle}>📊 Market Insights</Text>

                <View style={styles.insightRow}>
                  <Text style={styles.insightLabel}>Current Demand</Text>
                  <View
                    style={[
                      styles.demandBadge,
                      {
                        backgroundColor:
                          fishData.demand_level === 'High' ||
                          fishData.demand_level === 'Very High'
                            ? '#dcfce7'
                            : '#fef3c7',
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.demandBadgeText,
                        {
                          color:
                            fishData.demand_level === 'High' ||
                            fishData.demand_level === 'Very High'
                              ? '#15803d'
                              : '#b45309',
                        },
                      ]}
                    >
                      {fishData.demand_level}
                    </Text>
                  </View>
                </View>

                <View style={styles.insightRow}>
                  <Text style={styles.insightLabel}>Best Selling Time</Text>
                  <Text style={styles.insightValue}>6:00 AM - 10:00 AM</Text>
                </View>

                <View style={styles.insightRow}>
                  <Text style={styles.insightLabel}>Quantity Listed</Text>
                  <Text style={styles.insightValue}>{fishData.quantity} kg</Text>
                </View>

                <View style={styles.insightRow}>
                  <Text style={styles.insightLabel}>Location</Text>
                  <Text style={styles.insightValue}>{fishData.location}</Text>
                </View>

                {prediction.details && prediction.details.similar_transactions_analyzed && (
                  <View style={styles.insightRow}>
                    <Text style={styles.insightLabel}>Similar Transactions</Text>
                    <Text style={styles.insightValue}>
                      {prediction.details.similar_transactions_analyzed} records
                    </Text>
                  </View>
                )}
              </View>

              {/* Use Price Button */}
              <TouchableOpacity
                style={styles.usePriceButton}
                onPress={handleUsePredictedPrice}
              >
                <Text style={styles.usePriceButtonText}>✓ Use This Price</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* No Prediction State */}
          {!prediction && !isLoading && (
            <View style={[styles.predictionSection, IS_NARROW && styles.sectionFullWidth]}>
              <Text style={styles.sectionTitle}>AI Price Prediction</Text>
              <View style={styles.emptyState}>
                <Text style={styles.emptyStateIcon}>🔮</Text>
                <Text style={styles.emptyStateText}>
                  Fill in the catch details and click "Predict Market Price" to get AI-powered price recommendations
                </Text>
              </View>
            </View>
          )}

          {/* Loading State */}
          {isLoading && (
            <View style={[styles.predictionSection, IS_NARROW && styles.sectionFullWidth]}>
              <Text style={styles.sectionTitle}>AI Price Prediction</Text>
              <View style={styles.loadingState}>
                <ActivityIndicator size="large" color="#1a7fc4" />
                <Text style={styles.loadingStateText}>
                  Analyzing market data...
                </Text>
              </View>
            </View>
          )}
        </View>

        <View style={{ height: 30 }} />
      </ScrollView>

      {/* Weather Modal */}
      <WeatherModal
        visible={showWeatherModal}
        onClose={() => setShowWeatherModal(false)}
        temperature={fishData.temperature}
        humidity={fishData.humidity}
        onConfirm={(temp, humidity) => {
          handleInputChange('temperature', temp);
          handleInputChange('humidity', humidity);
          setShowWeatherModal(false);
        }}
      />
    </SafeAreaView>
  );
}

// ============================================================================
// WEATHER MODAL COMPONENT
// ============================================================================

const WeatherModal = ({ visible, onClose, temperature, humidity, onConfirm }) => {
  const [tempValue, setTempValue] = useState(temperature);
  const [humidityValue, setHumidityValue] = useState(humidity);

  return (
    <Modal visible={visible} transparent animationType="slide">
      <View style={modalStyles.overlay}>
        <View style={modalStyles.container}>
          <View style={modalStyles.header}>
            <Text style={modalStyles.title}>🌡️ Weather Condition</Text>
            <TouchableOpacity onPress={onClose}>
              <Text style={modalStyles.closeBtn}>✕</Text>
            </TouchableOpacity>
          </View>

          <View style={modalStyles.content}>
            {/* Temperature Input */}
            <View style={modalStyles.inputGroup}>
              <Text style={modalStyles.label}>Temperature (°C)</Text>
              <TextInput
                style={modalStyles.input}
                placeholder="Enter temperature"
                keyboardType="decimal-pad"
                value={tempValue}
                onChangeText={setTempValue}
                placeholderTextColor="#bbb"
              />
            </View>

            {/* Humidity Input */}
            <View style={modalStyles.inputGroup}>
              <Text style={modalStyles.label}>Humidity (%)</Text>
              <TextInput
                style={modalStyles.input}
                placeholder="Enter humidity (0-100)"
                keyboardType="decimal-pad"
                value={humidityValue}
                onChangeText={setHumidityValue}
                placeholderTextColor="#bbb"
              />
            </View>

            {/* Info */}
            <View style={modalStyles.infoBox}>
              <Text style={modalStyles.infoText}>
                💡 These values help predict catch quality and market demand based on environmental conditions.
              </Text>
            </View>

            {/* Buttons */}
            <View style={modalStyles.buttonRow}>
              <TouchableOpacity
                style={[modalStyles.button, modalStyles.cancelButton]}
                onPress={onClose}
              >
                <Text style={modalStyles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[modalStyles.button, modalStyles.confirmButton]}
                onPress={() => onConfirm(tempValue, humidityValue)}
              >
                <Text style={modalStyles.confirmButtonText}>Confirm</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
};

// ============================================================================
// STYLES
// ============================================================================

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#f0f4f8',
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },

  backButton: {
    width: 36,
    height: 36,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },

  backButtonText: {
    fontSize: 24,
    color: '#1a7fc4',
    fontWeight: '600',
  },

  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1a1a1a',
  },

  headerSubtitle: {
    fontSize: 12,
    color: '#999',
    marginTop: 2,
  },

  scrollContainer: {
    flex: 1,
  },

  scrollContent: {
    paddingBottom: 20,
  },

  mainContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 16,
    paddingVertical: 20,
    gap: 20,
  },

  detailsSection: {
    flex: 1,
    flexBasis: '48%',
    minWidth: 300,
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },

  predictionSection: {
    flex: 1,
    flexBasis: '48%',
    minWidth: 300,
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    overflow: 'hidden',
    position: 'relative',
  },

  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1a1a1a',
    marginBottom: 16,
  },

  formGroup: {
    marginBottom: 16,
  },

  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1a1a1a',
    marginBottom: 6,
  },

  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
    flexWrap: 'wrap',
  },

  weatherButton: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: '#e3f2fd',
    borderRadius: 6,
    maxWidth: '48%',
    minWidth: 90,
    flexShrink: 1,
    marginTop: 6,
  },

  weatherButtonText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#1a7fc4',
  },

  input: {
    backgroundColor: '#f5f7fa',
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#1a1a1a',
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },

  pickerContainer: {
    backgroundColor: '#f5f7fa',
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    marginBottom: 6,
  },

  pickerValue: {
    fontSize: 14,
    color: '#1a1a1a',
    fontWeight: '500',
  },

  optionsList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },

  optionItem: {
    backgroundColor: '#f5f7fa',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },

  optionItemSelected: {
    backgroundColor: '#1a7fc4',
    borderColor: '#1a7fc4',
  },

  optionText: {
    fontSize: 12,
    color: '#666',
    fontWeight: '500',
  },

  optionTextSelected: {
    color: '#fff',
  },

  weatherDisplay: {
    flexDirection: 'row',
    gap: 10,
  },

  weatherItem: {
    flex: 1,
    backgroundColor: '#f0f9ff',
    borderRadius: 6,
    padding: 10,
    borderLeftWidth: 3,
    borderLeftColor: '#1a7fc4',
  },

  weatherLabel: {
    fontSize: 11,
    color: '#666',
    marginBottom: 4,
  },

  weatherValue: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1a7fc4',
  },

  errorBox: {
    backgroundColor: '#fee2e2',
    borderLeftWidth: 3,
    borderLeftColor: '#ef4444',
    padding: 10,
    borderRadius: 6,
    marginBottom: 12,
  },

  errorText: {
    color: '#991b1b',
    fontSize: 13,
    fontWeight: '500',
  },

  predictButton: {
    backgroundColor: '#1a7fc4',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 8,
  },

  predictButtonDisabled: {
    opacity: 0.7,
  },

  predictButtonText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 14,
  },

  priceCard: {
    backgroundColor: '#dcfce7',
    borderLeftWidth: 4,
    borderLeftColor: '#17a97a',
    padding: 16,
    borderRadius: 8,
    marginBottom: 16,
  },

  priceCardLabel: {
    fontSize: 12,
    color: '#166534',
    fontWeight: '600',
    textTransform: 'uppercase',
    marginBottom: 6,
  },

  priceCardValue: {
    fontSize: 32,
    fontWeight: '700',
    color: '#17a97a',
    marginBottom: 6,
    flexShrink: 1,
    flexWrap: 'wrap',
  },

  sectionFullWidth: {
    width: '100%',
    marginTop: 12,
  },

  mainContainerNarrow: {
    flexDirection: 'column',
    paddingHorizontal: 12,
  },

  priceCardSubtitle: {
    fontSize: 12,
    color: '#4b7c59',
  },

  confidenceBox: {
    backgroundColor: '#f0f9ff',
    borderRadius: 8,
    padding: 12,
    marginBottom: 16,
  },

  confidenceLabel: {
    fontSize: 12,
    color: '#0369a1',
    fontWeight: '600',
    marginBottom: 8,
  },

  confidenceBar: {
    height: 6,
    backgroundColor: '#e0e7ff',
    borderRadius: 3,
    overflow: 'hidden',
    marginBottom: 6,
  },

  confidenceFill: {
    height: '100%',
    backgroundColor: '#1a7fc4',
  },

  confidenceText: {
    fontSize: 11,
    color: '#0c4a6e',
    fontWeight: '600',
  },

  insightsBox: {
    backgroundColor: '#fffbeb',
    borderLeftWidth: 3,
    borderLeftColor: '#f59e0b',
    padding: 12,
    borderRadius: 8,
    marginBottom: 16,
  },

  insightsTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#92400e',
    marginBottom: 10,
  },

  insightRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#fde68a',
    flexWrap: 'wrap',
  },

  insightLabel: {
    fontSize: 12,
    color: '#78350f',
    fontWeight: '500',
  },

  insightValue: {
    fontSize: 12,
    fontWeight: '700',
    color: '#b45309',
    flexShrink: 1,
    maxWidth: '65%'
  },

  insightsBox: {
    backgroundColor: '#fffbeb',
    borderLeftWidth: 3,
    borderLeftColor: '#f59e0b',
    padding: 12,
    borderRadius: 8,
    marginBottom: 16,
    overflow: 'hidden',
  },

  demandBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
    alignSelf: 'flex-start',
    marginLeft: 8,
  },

  demandBadgeText: {
    fontSize: 11,
    fontWeight: '600',
  },

  usePriceButton: {
    backgroundColor: '#17a97a',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },

  usePriceButtonText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 14,
  },

  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },

  emptyStateIcon: {
    fontSize: 48,
    marginBottom: 12,
  },

  emptyStateText: {
    fontSize: 13,
    color: '#999',
    textAlign: 'center',
    lineHeight: 18,
  },

  loadingState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },

  loadingStateText: {
    fontSize: 13,
    color: '#999',
    marginTop: 12,
  },

  dataSourceBadge: {
    backgroundColor: '#f3e8ff',
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginBottom: 12,
    borderLeftWidth: 2,
    borderLeftColor: '#a855f7',
    position: 'relative',
    zIndex: 1,
  },

  dataSourceText: {
    fontSize: 11,
    color: '#6b21a8',
    fontWeight: '600',
  },

  historicalStatsBox: {
    backgroundColor: '#f0fdf4',
    borderRadius: 8,
    padding: 12,
    marginBottom: 16,
    borderLeftWidth: 3,
    borderLeftColor: '#22c55e',
  },

  historicalStatsTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#166534',
    marginBottom: 10,
  },

  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 8,
  },

  statItem: {
    flex: 1,
    minWidth: '48%',
    backgroundColor: '#fff',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#bbf7d0',
  },

  statLabel: {
    fontSize: 10,
    color: '#4d7c0f',
    fontWeight: '600',
    marginBottom: 4,
  },

  statValue: {
    fontSize: 13,
    color: '#22c55e',
    fontWeight: '700',
  },

  analysisNote: {
    fontSize: 10,
    color: '#4d7c0f',
    fontWeight: '500',
    fontStyle: 'italic',
  },
});

const modalStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },

  container: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingBottom: 20,
  },

  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },

  title: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1a1a1a',
  },

  closeBtn: {
    fontSize: 24,
    color: '#999',
  },

  content: {
    paddingHorizontal: 16,
    paddingVertical: 16,
  },

  inputGroup: {
    marginBottom: 16,
  },

  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1a1a1a',
    marginBottom: 6,
  },

  input: {
    backgroundColor: '#f5f7fa',
    borderRadius: 6,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#1a1a1a',
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },

  infoBox: {
    backgroundColor: '#f0f9ff',
    borderLeftWidth: 3,
    borderLeftColor: '#1a7fc4',
    padding: 10,
    borderRadius: 6,
    marginBottom: 16,
  },

  infoText: {
    fontSize: 12,
    color: '#0369a1',
    lineHeight: 16,
  },

  buttonRow: {
    flexDirection: 'row',
    gap: 10,
  },

  button: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },

  cancelButton: {
    backgroundColor: '#f5f7fa',
  },

  cancelButtonText: {
    color: '#1a1a1a',
    fontWeight: '600',
  },

  confirmButton: {
    backgroundColor: '#1a7fc4',
  },

  confirmButtonText: {
    color: '#fff',
    fontWeight: '600',
  },
});
