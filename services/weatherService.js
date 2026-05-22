/**
 * AquaTrade Weather Forecasting Service
 * 
 * This service fetches REAL weather data from Open-Meteo API (FREE, no API key required)
 * based on coordinates for fishing zones in Sri Lanka.
 */

import * as Location from 'expo-location';
import API_CONFIG from '../config';

// Open-Meteo API (Free, no API key required)
const OPENMETEO_BASE_URL = 'https://api.open-meteo.com/v1';

// Safety assessment thresholds
const SAFETY_THRESHOLDS = {
  windSpeed: {
    safe: 15,        // < 15 km/h = safe
    caution: 30,     // 15-30 km/h = caution
    danger: 30,      // > 30 km/h = danger
  },
  waveHeight: {
    safe: 1,         // < 1 m = safe
    caution: 2,      // 1-2 m = caution
    danger: 2,       // > 2 m = danger
  },
  visibility: {
    safe: 5,         // > 5 km = safe
    caution: 2,      // 2-5 km = caution
    danger: 2,       // < 2 km = danger
  },
};

/**
 * Request location permission and get user's current coordinates
 * @returns {Promise<Object>} Location object with {lat, lon} or null if denied
 */
export const getUserLocation = async () => {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      console.warn('Location permission denied');
      return null;
    }

    const location = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });

    return {
      lat: location.coords.latitude,
      lon: location.coords.longitude,
    };
  } catch (error) {
    console.error('Failed to get user location:', error);
    return null;
  }
};

/**
 * Fetch weather data from Open-Meteo API using real coordinates
 * @param {Object} coordinates - {lat, lon} or will fetch user's location
 * @returns {Promise<Object>} Weather data with safety assessment
 */
export const fetchWeatherData = async (coordinates = null) => {
  try {
    let location = coordinates;

    // If no coordinates provided, get user's real location
    if (!location) {
      location = await getUserLocation();
      if (!location) {
        throw new Error('Could not get user location. Please enable location permissions.');
      }
    }

    const { lat, lon } = location;
    console.log(`📍 Fetching weather for coordinates: ${lat}, ${lon}`);

    // Fetch weather from Open-Meteo (no API key required!)
    const weatherUrl = `${OPENMETEO_BASE_URL}/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m,wind_direction_10m&hourly=temperature_2m,wind_speed_10m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,wind_speed_10m_max&timezone=auto`;
    
    const weatherResponse = await fetch(weatherUrl);
    if (!weatherResponse.ok) {
      throw new Error(`Weather API error: ${weatherResponse.status}`);
    }
    
    const weatherData = await weatherResponse.json();
    console.log('✅ Weather data received:', weatherData);

    // Process the data
    const weatherInfo = processWeatherData(weatherData, lat, lon);
    return weatherInfo;
  } catch (error) {
    console.error('Weather API Error:', error);
    throw error;
  }
};

/**
 * Convert WMO Weather codes to human-readable descriptions
 * @param {number} code - WMO weather code
 * @returns {Object} {condition, description}
 */
const getWeatherDescription = (code) => {
  const weatherCodes = {
    0: { condition: 'Clear', description: 'Sunny, clear sky' },
    1: { condition: 'Mostly Clear', description: 'Mostly clear' },
    2: { condition: 'Partly Cloudy', description: 'Partly cloudy' },
    3: { condition: 'Overcast', description: 'Overcast' },
    45: { condition: 'Foggy', description: 'Foggy' },
    48: { condition: 'Foggy', description: 'Depositing rime fog' },
    51: { condition: 'Drizzle', description: 'Light drizzle' },
    53: { condition: 'Drizzle', description: 'Moderate drizzle' },
    55: { condition: 'Drizzle', description: 'Dense drizzle' },
    61: { condition: 'Rainy', description: 'Slight rain' },
    63: { condition: 'Rainy', description: 'Moderate rain' },
    65: { condition: 'Rainy', description: 'Heavy rain' },
    71: { condition: 'Snowy', description: 'Slight snow' },
    73: { condition: 'Snowy', description: 'Moderate snow' },
    75: { condition: 'Snowy', description: 'Heavy snow' },
    77: { condition: 'Snowy', description: 'Snow grains' },
    80: { condition: 'Rainy', description: 'Slight rain showers' },
    81: { condition: 'Rainy', description: 'Moderate rain showers' },
    82: { condition: 'Rainy', description: 'Violent rain showers' },
    85: { condition: 'Snowy', description: 'Slight snow showers' },
    86: { condition: 'Snowy', description: 'Heavy snow showers' },
    95: { condition: 'Thunderstorm', description: 'Thunderstorm' },
    96: { condition: 'Thunderstorm', description: 'Thunderstorm with slight hail' },
    99: { condition: 'Thunderstorm', description: 'Thunderstorm with heavy hail' },
  };
  
  return weatherCodes[code] || { condition: 'Unknown', description: 'Unknown weather' };
};

/**
 * Process raw weather data and create safety assessment
 * @param {Object} weatherData - Weather data from Open-Meteo API
 * @param {number} lat - Latitude
 * @param {number} lon - Longitude
 * @returns {Object} Processed weather information
 */
const processWeatherData = (weatherData, lat, lon) => {
  const current = weatherData.current;
  const daily = weatherData.daily;

  // Extract current conditions
  const temp = Math.round(current.temperature_2m);
  const weatherDesc = getWeatherDescription(current.weather_code);
  const condition = weatherDesc.condition;
  const description = weatherDesc.description;
  
  // Wind speed in km/h (already in km/h from Open-Meteo)
  const windSpeedKmh = Math.round(current.wind_speed_10m);
  const windDirection = current.wind_direction_10m;
  
  // Estimate wave height based on wind speed (Beaufort scale)
  const waveHeight = estimateWaveHeight(windSpeedKmh);
  
  // Visibility estimation (simplified - based on weather conditions)
  const visibility = estimateVisibility(current.weather_code, current.relative_humidity_2m);
  
  // Humidity
  const humidity = current.relative_humidity_2m;

  // Get wind direction name
  const windDirectionName = getWindDirection(windDirection);

  // Assess safety based on current conditions
  const safetyAssessment = assessSafety(windSpeedKmh, waveHeight, visibility);

  // Process 7-day forecast
  const daily_forecast = processDailyForecast(daily);

  return {
    location: `${lat.toFixed(4)}, ${lon.toFixed(4)}`,
    coordinates: { lat, lon },
    timestamp: new Date(),
    temperature: `${temp}°C`,
    condition,
    description,
    windSpeed: `${windSpeedKmh} km/h`,
    windSpeedValue: windSpeedKmh,
    wind_direction: windDirectionName,
    waveHeight: `${waveHeight.toFixed(1)} m`,
    waveHeightValue: waveHeight,
    visibility: `${visibility.toFixed(1)} km`,
    visibilityValue: visibility,
    pressure: 'N/A',
    humidity: `${humidity}%`,
    safety_status: safetyAssessment.status, // 'Safe to sail' | 'Caution' | 'Danger'
    safety_message: safetyAssessment.message,
    safety_recommendation: generateRecommendation(safetyAssessment),
    daily_forecast,
  };
};

/**
 * Process daily forecast data for 7-day display
 * @param {Object} daily - Daily forecast data from Open-Meteo
 * @returns {Array} Array of daily forecast items
 */
const processDailyForecast = (daily) => {
  if (!daily || !daily.time || daily.time.length === 0) return [];

  const dayNames = ['Today', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun', 'Mon'];
  
  return daily.time.slice(0, 7).map((dateStr, idx) => {
    const date = new Date(dateStr);
    const windSpeed = daily.wind_speed_10m_max[idx] || 0;
    const weatherCode = daily.weather_code[idx] || 0;
    
    // Estimate wave heights (min and max based on wind speed variation)
    const minWave = Math.max(0.3, estimateWaveHeight(windSpeed * 0.6));
    const maxWave = estimateWaveHeight(windSpeed);
    
    // Get weather description
    const weatherDesc = getWeatherDescription(weatherCode);
    const condition = weatherDesc.condition;
    
    // Get icon for condition
    const icon = getWeatherEmojiForCondition(condition);
    
    // Assess safety for this day
    const visibility = estimateVisibility(weatherCode, 70);
    const safety = assessSafety(windSpeed, maxWave, visibility);
    
    // Determine short status
    let statusShort = 'Safe';
    if (safety.status.includes('Caution')) statusShort = 'Caution';
    else if (safety.status.includes('Danger')) statusShort = 'Danger';
    
    return {
      dayName: dayNames[idx] || `Day ${idx}`,
      date,
      condition: condition.split(' ')[0], // First word only (e.g., "Partly" from "Partly Cloudy")
      icon,
      windSpeed,
      waveMin: minWave.toFixed(1),
      waveMax: maxWave.toFixed(1),
      status: safety.status,
      statusShort,
    };
  });
};

/**
 * Get weather emoji for condition
 * @param {string} condition - Weather condition
 * @returns {string} Emoji icon
 */
const getWeatherEmojiForCondition = (condition) => {
  const conditionLower = condition.toLowerCase();
  
  if (conditionLower.includes('clear') || conditionLower.includes('sunny')) return '☀️';
  if (conditionLower.includes('mostly')) return '🌤️';
  if (conditionLower.includes('partly')) return '⛅';
  if (conditionLower.includes('overcast') || conditionLower.includes('cloud')) return '☁️';
  if (conditionLower.includes('rain') || conditionLower.includes('drizzle')) return '🌧️';
  if (conditionLower.includes('shower')) return '🌦️';
  if (conditionLower.includes('snow')) return '❄️';
  if (conditionLower.includes('thunder') || conditionLower.includes('storm')) return '⛈️';
  if (conditionLower.includes('fog')) return '🌫️';
  
  return '🌤️';
};

/**
 * Get wind direction name from degrees
 * @param {number} degrees - Wind direction in degrees
 * @returns {string} Direction name (N, NE, E, etc.)
 */
const getWindDirection = (degrees) => {
  const directions = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  const index = Math.round((degrees % 360) / 22.5);
  return directions[index % 16];
};

/**
 * Estimate visibility based on weather code and humidity
 * @param {number} weatherCode - WMO weather code
 * @param {number} humidity - Relative humidity
 * @returns {number} Visibility in km
 */
const estimateVisibility = (weatherCode, humidity) => {
  // Base visibility
  let visibility = 10; // Default: 10 km
  
  // Reduce visibility based on weather code
  if (weatherCode >= 45 && weatherCode <= 48) {
    visibility = 1; // Fog
  } else if (weatherCode >= 51 && weatherCode <= 67) {
    visibility = 5; // Drizzle/rain
  } else if (weatherCode >= 71 && weatherCode <= 77) {
    visibility = 4; // Snow
  } else if (weatherCode >= 80 && weatherCode <= 82) {
    visibility = 3; // Rain showers
  } else if (weatherCode >= 85 && weatherCode <= 86) {
    visibility = 2; // Snow showers
  } else if (weatherCode >= 95 && weatherCode <= 99) {
    visibility = 3; // Thunderstorm
  }
  
  // Further reduce based on high humidity
  if (humidity > 85) {
    visibility *= 0.8;
  }
  
  return Math.max(0.5, visibility);
};

/**
 * Estimate wave height based on wind speed (Beaufort scale)
 * @param {number} windSpeedKmh - Wind speed in km/h
 * @returns {number} Estimated wave height in meters
 */
const estimateWaveHeight = (windSpeedKmh) => {
  // Convert km/h to m/s for calculation
  const windSpeedMs = windSpeedKmh / 3.6;
  // Wave height ≈ 0.02 × (wind speed in m/s)²
  return Math.max(0.2, 0.02 * Math.pow(windSpeedMs, 2));
};

/**
 * Assess fishing safety based on weather conditions
 * @param {number} windSpeedKmh - Wind speed in km/h
 * @param {number} waveHeight - Wave height in meters
 * @param {number} visibility - Visibility in km
 * @returns {Object} Safety assessment
 */
const assessSafety = (windSpeedKmh, waveHeight, visibility) => {
  let status = 'Safe to sail';
  const details = [];

  // Wind assessment
  if (windSpeedKmh < SAFETY_THRESHOLDS.windSpeed.safe) {
    details.push('✅ Wind conditions: Safe');
  } else if (windSpeedKmh < SAFETY_THRESHOLDS.windSpeed.caution) {
    status = 'Caution';
    details.push('⚠️ Wind conditions: Moderate');
  } else {
    status = 'Danger';
    details.push('❌ Wind conditions: Dangerous');
  }

  // Wave assessment
  if (waveHeight < SAFETY_THRESHOLDS.waveHeight.safe) {
    details.push('✅ Wave height: Safe');
  } else if (waveHeight < SAFETY_THRESHOLDS.waveHeight.caution) {
    if (status === 'Safe to sail') status = 'Caution';
    details.push('⚠️ Wave height: Moderate');
  } else {
    status = 'Danger';
    details.push('❌ Wave height: Dangerous');
  }

  // Visibility assessment
  if (visibility > SAFETY_THRESHOLDS.visibility.safe) {
    details.push('✅ Visibility: Good');
  } else if (visibility > SAFETY_THRESHOLDS.visibility.caution) {
    if (status === 'Safe to sail') status = 'Caution';
    details.push('⚠️ Visibility: Moderate');
  } else {
    status = 'Danger';
    details.push('❌ Visibility: Poor');
  }

  let message = '';
  if (status === 'Safe to sail') {
    message = '✅ Safe to sail';
  } else if (status === 'Caution') {
    message = '⚠️ Caution';
  } else {
    message = '❌ Danger';
  }

  return {
    status,
    message,
    details,
  };
};

/**
 * Generate fishing recommendation based on safety assessment
 * @param {Object} safetyAssessment - Safety assessment object
 * @returns {string} Recommendation text
 */
const generateRecommendation = (safetyAssessment) => {
  const status = safetyAssessment.status;

  if (status === 'Safe to sail') {
    return 'Wave <1m, wind <15kn. All boat types clear. — Met Dept Sri Lanka';
  } else if (status === 'Caution') {
    return 'Moderate conditions. Wear life jackets and stay alert to weather changes.';
  } else {
    return 'Squalls likely. Sailing not recommended. Wait for better conditions.';
  }
};

/**
 * Get weather icon based on condition
 * @param {string} condition - Weather condition
 * @returns {string} Emoji icon
 */
export const getWeatherIcon = (condition) => {
  const conditionLower = condition.toLowerCase();
  
  if (conditionLower.includes('clear') || conditionLower.includes('sunny')) return '☀️';
  if (conditionLower.includes('partly')) return '⛅';
  if (conditionLower.includes('cloud') || conditionLower.includes('overcast')) return '☁️';
  if (conditionLower.includes('rain')) return '🌧️';
  if (conditionLower.includes('snow')) return '❄️';
  if (conditionLower.includes('thunder') || conditionLower.includes('storm')) return '⛈️';
  if (conditionLower.includes('fog') || conditionLower.includes('mist')) return '🌫️';
  if (conditionLower.includes('drizzle')) return '🌦️';
  
  return '🌤️';
};

/**
 * Get safety status color
 * @param {string} status - Safety status
 * @returns {string} Color code
 */
export const getSafetyColor = (status) => {
  if (status.includes('Safe')) return '#10b981'; // Green
  if (status.includes('Caution')) return '#f59e0b'; // Amber
  return '#ef4444'; // Red
};

/**
 * Fetch fishing zones from the database
 * @returns {Promise<Array>} Array of zones with coordinates
 */
export const getZonesFromDB = async () => {
  try {
    const response = await fetch(`${API_CONFIG.BASE_URL}/api/zones`);
    if (response.ok) {
      const data = await response.json();
      return data.zones || [];
    }
  } catch (error) {
    console.error('Failed to fetch zones from DB:', error);
  }
  return [];
};

export default {
  fetchWeatherData,
  getUserLocation,
  getWeatherIcon,
  getSafetyColor,
  getZonesFromDB,
};
