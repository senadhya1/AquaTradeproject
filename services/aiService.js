/**
 * AquaTrade AI Price Prediction Integration
 * React Native Service for Communicating with TensorFlow Model API
 *
 * This module provides a clean interface for React Native components
 * to interact with the AI price forecasting backend.
 */

import axios from 'axios';
import API_CONFIG from '../config';

// ============================================================================
// AI SERVICE CONFIGURATION
// ============================================================================

const AI_API_BASE_URL = `${API_CONFIG.BASE_URL}/api/ai`;

const AI_API_CONFIG = {
  BASE_URL: AI_API_BASE_URL,
  TIMEOUT: 30000, // 30 seconds
  RETRY_ATTEMPTS: 3,
  RETRY_DELAY: 1000,
};

// Create axios instance with timeout
const aiClient = axios.create({
  baseURL: AI_API_CONFIG.BASE_URL,
  timeout: AI_API_CONFIG.TIMEOUT,
});

// ============================================================================
// ERROR HANDLING
// ============================================================================

class AIServiceError extends Error {
  constructor(message, code, originalError) {
    super(message);
    this.name = 'AIServiceError';
    this.code = code;
    this.originalError = originalError;
  }
}

const handleError = (error, endpoint) => {
  console.error(`[AI Service] Error in ${endpoint}:`, error);

  if (error.response) {
    // Server responded with error status
    const status = error.response.status;
    const data = error.response.data;
    return new AIServiceError(
      data?.error || `Server error (${status})`,
      status,
      error
    );
  } else if (error.request) {
    // Request made but no response
    return new AIServiceError(
      'No response from AI service',
      'NO_RESPONSE',
      error
    );
  } else {
    return new AIServiceError(
      'Failed to make request to AI service',
      'REQUEST_ERROR',
      error
    );
  }
};

// ============================================================================
// SERVICE HEALTH CHECK
// ============================================================================

/**
 * Check if AI service is healthy and available
 */
export const checkAIServiceHealth = async () => {
  try {
    const response = await aiClient.get('/health');
    return {
      healthy: response.data.status === 'healthy',
      data: response.data,
    };
  } catch (error) {
    console.warn('[AI Service] Health check failed:', error.message);
    return {
      healthy: false,
      error: handleError(error, 'health-check'),
    };
  }
};

/**
 * Get AI service status and model information
 */
export const getAIServiceStatus = async () => {
  try {
    const response = await aiClient.get('/status');
    return {
      success: true,
      data: response.data,
    };
  } catch (error) {
    throw handleError(error, 'status');
  }
};

// ============================================================================
// PRICE PREDICTION
// ============================================================================

/**
 * Predict market price for a fish catch
 *
 * @param {Object} fishData - Fish catch information
 * @param {string} fishData.fish_type - Type of fish (e.g., 'Tuna')
 * @param {number} fishData.quantity - Quantity in kg
 * @param {string} fishData.demand_level - Demand level ('Low', 'Medium', 'High', 'Very High')
 * @param {string} fishData.location - Location/district
 * @param {number} fishData.temperature - Temperature in Celsius
 * @param {number} fishData.humidity - Humidity percentage
 * @param {number} fishData.price_history_avg - Average of past 5 sales
 * @param {number} fishData.season - Season code (0-3)
 *
 * @returns {Promise<Object>} Prediction result
 */
export const predictPrice = async (fishData) => {
  try {
    // Validate required fields
    const requiredFields = [
      'fish_type',
      'quantity',
      'demand_level',
      'location',
      'temperature',
      'humidity',
      'price_history_avg',
      'season',
    ];

    const missingFields = requiredFields.filter((field) => !(field in fishData));
    if (missingFields.length > 0) {
      throw new AIServiceError(
        `Missing required fields: ${missingFields.join(', ')}`,
        'VALIDATION_ERROR'
      );
    }

    const response = await aiClient.post('/predict-price', fishData);

    if (!response.data.success) {
      throw new AIServiceError(
        response.data.error || 'Prediction failed',
        'PREDICTION_ERROR'
      );
    }

    return {
      success: true,
      predicted_price: response.data.predicted_price,
      predictedPrice: response.data.predicted_price, // For backward compatibility
      currency: response.data.currency,
      confidence: response.data.confidence,
      data_source: response.data.data_source,
      historical_stats: response.data.historical_stats,
      details: response.data.details,
      timestamp: response.data.timestamp,
    };
  } catch (error) {
    if (error instanceof AIServiceError) {
      throw error;
    }
    throw handleError(error, 'predict-price');
  }
};

/**
 * Batch predict prices for multiple fish catches
 *
 * @param {Array<Object>} predictions - Array of fish catch data
 * @returns {Promise<Object>} Array of prediction results
 */
export const batchPredictPrices = async (predictions) => {
  try {
    if (!Array.isArray(predictions) || predictions.length === 0) {
      throw new AIServiceError('Predictions must be a non-empty array', 'VALIDATION_ERROR');
    }

    if (predictions.length > 100) {
      throw new AIServiceError('Maximum 100 predictions per request', 'VALIDATION_ERROR');
    }

    const response = await aiClient.post('/predict-batch', { predictions });

    return {
      success: true,
      count: response.data.count,
      predictions: response.data.predictions,
      timestamp: response.data.timestamp,
    };
  } catch (error) {
    if (error instanceof AIServiceError) {
      throw error;
    }
    throw handleError(error, 'predict-batch');
  }
};

// ============================================================================
// MARKET ANALYSIS
// ============================================================================

/**
 * Get market trend analysis for a specific location
 *
 * @param {string} location - Location/district
 * @param {Object} options - Query options
 * @param {number} options.days - Number of days to analyze (default: 30)
 * @param {string} options.fishType - Filter by fish type (optional)
 *
 * @returns {Promise<Object>} Market trend analysis
 */
export const getMarketTrends = async (location, options = {}) => {
  try {
    const params = {
      days: options.days || 30,
    };

    if (options.fishType) {
      params.fish_type = options.fishType;
    }

    const response = await aiClient.get(`/market-trends/${location}`, { params });

    return {
      success: true,
      location: response.data.location,
      analysis: response.data.analysis,
      timestamp: response.data.timestamp,
    };
  } catch (error) {
    throw handleError(error, 'market-trends');
  }
};

/**
 * Compare predicted prices across different locations
 *
 * @param {string} fishType - Type of fish
 * @param {number} quantity - Quantity in kg
 *
 * @returns {Promise<Object>} Price comparison by location
 */
export const getPriceComparison = async (fishType, quantity) => {
  try {
    const params = {
      fish_type: fishType,
      quantity,
    };

    const response = await aiClient.get('/price-comparison', { params });

    return {
      success: true,
      fishType: response.data.fish_type,
      quantity: response.data.quantity,
      locations: response.data.locations,
      bestLocation: response.data.best_location,
      bestPrice: response.data.best_price,
      timestamp: response.data.timestamp,
    };
  } catch (error) {
    throw handleError(error, 'price-comparison');
  }
};

// ============================================================================
// DATA COLLECTION FOR RETRAINING
// ============================================================================

/**
 * Record actual transaction data for model retraining
 *
 * @param {Object} transaction - Transaction data
 * @param {string} transaction.fish_type - Type of fish
 * @param {number} transaction.quantity - Quantity sold
 * @param {number} transaction.predicted_price - AI predicted price
 * @param {number} transaction.actual_price - Actual selling price
 * @param {string} transaction.demand_level - Demand level
 * @param {string} transaction.location - Location
 * @param {boolean} transaction.sold - Whether item sold
 * @param {string} transaction.user_id - Fisherman user ID
 *
 * @returns {Promise<Object>} Confirmation
 */
export const recordTransaction = async (transaction) => {
  try {
    const response = await aiClient.post('/record-transaction', transaction);

    return {
      success: true,
      message: response.data.message,
      timestamp: response.data.timestamp,
    };
  } catch (error) {
    // Log but don't fail - transaction recording is not critical
    console.warn('[AI Service] Failed to record transaction:', error.message);
    return {
      success: false,
      message: 'Failed to record transaction',
      error: error.message,
    };
  }
};

// ============================================================================
// MODEL INFORMATION
// ============================================================================

/**
 * Get model performance metrics
 */
export const getModelMetrics = async () => {
  try {
    const response = await aiClient.get('/metrics');

    return {
      success: true,
      metrics: response.data.metrics,
      timestamp: response.data.timestamp,
    };
  } catch (error) {
    throw handleError(error, 'metrics');
  }
};

/**
 * Get supported features (fish types, locations, etc.)
 */
export const getSupportedFeatures = async () => {
  try {
    const response = await aiClient.get('/supported-features');

    return {
      fishTypes: response.data.fish_types,
      demandLevels: response.data.demand_levels,
      locations: response.data.locations,
      seasons: response.data.seasons,
    };
  } catch (error) {
    throw handleError(error, 'supported-features');
  }
};

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

/**
 * Calculate season code based on current date
 * Sri Lankan fishing seasons:
 * - Southwest Monsoon: May to September (code: 0)
 * - Northeast Monsoon: December to March (code: 1)
 * - Inter-monsoon periods: April & October-November (code: 2, 3)
 */
export const getCurrentSeason = () => {
  const month = new Date().getMonth() + 1; // 1-12

  if (month >= 5 && month <= 9) return 0; // Southwest Monsoon
  if (month >= 12 || month <= 3) return 1; // Northeast Monsoon
  if (month === 4) return 2; // Inter-monsoon 1
  return 3; // Inter-monsoon 2
};

/**
 * Format price prediction result for display
 */
export const formatPredictionResult = (result) => {
  if (!result.success) {
    return {
      displayPrice: '—',
      displayConfidence: '—',
      displayRange: 'No prediction available',
    };
  }

  const basePrice = result.predictedPrice;
  const lowerBound = Math.round(basePrice * 0.95);
  const upperBound = Math.round(basePrice * 1.05);

  return {
    displayPrice: `Rs. ${basePrice.toFixed(2)}`,
    displayConfidence: `${(result.confidence * 100).toFixed(0)}%`,
    displayRange: `Rs. ${lowerBound} - Rs. ${upperBound}`,
    rawPrice: basePrice,
  };
};

// ============================================================================
// RETRY LOGIC FOR FAILED REQUESTS
// ============================================================================

/**
 * Retry a function with exponential backoff
 */
export const withRetry = async (fn, maxAttempts = AI_API_CONFIG.RETRY_ATTEMPTS) => {
  let lastError;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      console.warn(
        `[AI Service] Attempt ${attempt}/${maxAttempts} failed, retrying...`
      );

      if (attempt < maxAttempts) {
        await new Promise((resolve) =>
          setTimeout(
            resolve,
            AI_API_CONFIG.RETRY_DELAY * Math.pow(2, attempt - 1)
          )
        );
      }
    }
  }

  throw lastError;
};

// ============================================================================
// EXPORT ALL FUNCTIONS
// ============================================================================

export default {
  // Health & Status
  checkAIServiceHealth,
  getAIServiceStatus,

  // Predictions
  predictPrice,
  batchPredictPrices,

  // Market Analysis
  getMarketTrends,
  getPriceComparison,

  // Data Collection
  recordTransaction,

  // Model Info
  getModelMetrics,
  getSupportedFeatures,

  // Utilities
  getCurrentSeason,
  formatPredictionResult,
  withRetry,

  // Error Class
  AIServiceError,
};
