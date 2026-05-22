import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ActivityIndicator,
  ScrollView, Modal, SafeAreaView, StatusBar, TextInput, Alert,
} from 'react-native';
import { fetchWeatherData } from '../services/weatherService';
import API_CONFIG from '../config';

const ZONES = {
  Negombo: { lat: 6.1856, lon: 79.8372 },
  Chilaw: { lat: 6.5844, lon: 79.8008 },
  Colombo: { lat: 6.9271, lon: 80.7744 },
  Galle: { lat: 6.0535, lon: 80.2157 },
  Trincomalee: { lat: 8.5874, lon: 81.2868 },
};

export default function WeatherForecastCard({ userZone = 'Negombo', user = null, onPress }) {
  const [weatherData, setWeatherData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [selectedZone, setSelectedZone] = useState(userZone);
  const [showModal, setShowModal] = useState(false);
  const [showAddLocation, setShowAddLocation] = useState(false);
  const [customZones, setCustomZones] = useState([]);
  const [newLocationName, setNewLocationName] = useState('');
  const [newLocationLat, setNewLocationLat] = useState('');
  const [newLocationLon, setNewLocationLon] = useState('');
  const [addingLocation, setAddingLocation] = useState(false);

  const API_URL = API_CONFIG.BASE_URL;

  useEffect(() => {
    loadWeatherData(selectedZone);
    if (user?.id && showModal) {
      fetchCustomLocations(user.id);
    }
  }, [selectedZone, showModal]);

  const fetchCustomLocations = async (userId) => {
    try {
      const res = await fetch(`${API_URL}/api/custom-locations/${userId}`);
      const data = await res.json();
      if (data.success) {
        setCustomZones(data.locations || []);
      }
    } catch (err) {
      console.warn('Failed to fetch custom locations:', err);
    }
  };

  const handleAddLocation = async () => {
    if (!newLocationName.trim() || !newLocationLat.trim() || !newLocationLon.trim()) {
      Alert.alert('Error', 'Please fill all fields');
      return;
    }

    const lat = parseFloat(newLocationLat);
    const lon = parseFloat(newLocationLon);

    if (isNaN(lat) || isNaN(lon)) {
      Alert.alert('Error', 'Latitude and Longitude must be valid numbers');
      return;
    }

    if (lat < -90 || lat > 90) {
      Alert.alert('Error', 'Latitude must be between -90 and 90');
      return;
    }

    if (lon < -180 || lon > 180) {
      Alert.alert('Error', 'Longitude must be between -180 and 180');
      return;
    }

    setAddingLocation(true);
    try {
      const res = await fetch(`${API_URL}/api/custom-locations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: user.id,
          location_name: newLocationName,
          latitude: lat,
          longitude: lon
        })
      });

      const data = await res.json();
      if (data.success) {
        setNewLocationName('');
        setNewLocationLat('');
        setNewLocationLon('');
        fetchCustomLocations(user.id);
        Alert.alert('Success', 'Location added successfully!');
      } else {
        Alert.alert('Error', data.error || 'Failed to add location');
      }
    } catch (err) {
      Alert.alert('Error', err.message);
    } finally {
      setAddingLocation(false);
    }
  };

  const handleDeleteLocation = async (locationId) => {
    Alert.alert(
      'Delete Location',
      'Are you sure?',
      [
        { text: 'Cancel', onPress: () => {} },
        {
          text: 'Delete',
          onPress: async () => {
            try {
              const res = await fetch(`${API_URL}/api/custom-locations/${locationId}`, {
                method: 'DELETE'
              });
              const data = await res.json();
              if (data.success) {
                fetchCustomLocations(user.id);
                Alert.alert('Deleted', 'Location removed');
              }
            } catch (err) {
              Alert.alert('Error', err.message);
            }
          }
        }
      ]
    );
  };

  const loadWeatherData = async (zone) => {
    setLoading(true);
    try {
      const coords = ZONES[zone];
      if (!coords) {
        console.warn(`Zone ${zone} not found`);
        setLoading(false);
        return;
      }
      const data = await fetchWeatherData(coords);
      setWeatherData(data);
      console.log('✅ Weather data loaded:', data);
    } catch (error) {
      console.error('Failed to load weather:', error);
    } finally {
      setLoading(false);
    }
  };

  const getSafetyColor = (status) => {
    if (status.includes('Safe')) return '#17a97a';
    if (status.includes('Caution')) return '#f59e0b';
    return '#ef4444';
  };

  const getSafetyBgColor = (status) => {
    if (status.includes('Safe')) return '#d1fae5';
    if (status.includes('Caution')) return '#fef3c7';
    return '#fee2e2';
  };

  return (
    <>
      {/* Weather Button Card */}
      <TouchableOpacity
        style={s.weatherButton}
        onPress={() => setShowModal(true)}
      >
        <View style={s.weatherButtonContent}>
          <View style={s.weatherButtonIconBox}>
            <Text style={s.weatherButtonIcon}>🌊</Text>
          </View>
          <View style={s.weatherButtonTextBox}>
            <Text style={s.weatherButtonTitle}>Sea Forecast</Text>
            <Text style={s.weatherButtonSubtitle}>Safe sailing conditions</Text>
          </View>
          <Text style={s.weatherButtonArrow}>→</Text>
        </View>
      </TouchableOpacity>

      {/* Weather Modal */}
      <Modal
        visible={showModal}
        animationType="slide"
        onRequestClose={() => setShowModal(false)}
      >
        <SafeAreaView style={s.modalSafe}>
          <StatusBar barStyle="dark-content" backgroundColor="#f0f4f8" />
          <ScrollView style={s.modalScroll} showsVerticalScrollIndicator={false}>
            {/* Header */}
            <View style={s.modalHeader}>
              <TouchableOpacity onPress={() => setShowModal(false)}>
                <Text style={s.modalClose}>✕</Text>
              </TouchableOpacity>
              <Text style={s.modalTitle}>Sea Forecast</Text>
              <View style={{ width: 30 }} />
            </View>

            {/* Zone Selector */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.zoneScroll}>
              {Object.keys(ZONES).map((zone) => (
                <TouchableOpacity
                  key={zone}
                  style={[s.zoneTag, selectedZone === zone && s.zoneTagActive]}
                  onPress={() => setSelectedZone(zone)}
                >
                  <Text style={[s.zoneTagText, selectedZone === zone && s.zoneTagTextActive]}>
                    ● {zone}
                  </Text>
                </TouchableOpacity>
              ))}
              {customZones.map((zone) => (
                <TouchableOpacity
                  key={zone.id}
                  style={[s.zoneTag, selectedZone === zone.location_name && s.zoneTagActive]}
                  onPress={() => setSelectedZone(zone.location_name)}
                  onLongPress={() => handleDeleteLocation(zone.id)}
                >
                  <Text style={[s.zoneTagText, selectedZone === zone.location_name && s.zoneTagTextActive]}>
                    📍 {zone.location_name}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            {/* Add Location Button */}
            <TouchableOpacity
              style={s.addLocationButton}
              onPress={() => setShowAddLocation(true)}
            >
              <Text style={s.addLocationButtonIcon}>➕</Text>
              <Text style={s.addLocationButtonText}>Add More Locations</Text>
            </TouchableOpacity>

            {loading ? (
              <View style={s.loadingContainer}>
                <ActivityIndicator size="large" color="#1a7fc4" />
                <Text style={s.loadingText}>Loading forecast...</Text>
              </View>
            ) : weatherData ? (
              <>
                {/* Main Weather Card */}
                <View style={s.mainWeatherCard}>
                  <Text style={s.mainZoneLabel}>{selectedZone} sea zone</Text>
                  <View style={s.mainWeatherRow}>
                    <View>
                      <Text style={s.mainCondition}>{weatherData.condition}</Text>
                      <Text style={s.mainDescription}>
                        {weatherData.condition === 'Calm' ? 'Calm — safe to sail' : weatherData.description}
                      </Text>
                    </View>
                    <Text style={s.mainTemp}>{weatherData.temperature.replace('°C', '')}<Text style={s.tempUnit}>°C</Text></Text>
                  </View>

                  {/* Safety Advisory */}
                  <View style={[s.safetyAdvisory, { backgroundColor: getSafetyBgColor(weatherData.safety_status) }]}>
                    <Text style={[s.safetyIcon]}>⚓</Text>
                    <Text style={[s.safetyText, { color: getSafetyColor(weatherData.safety_status) }]}>
                      {weatherData.safety_status}
                    </Text>
                  </View>

                  {/* Weather Metrics Grid */}
                  <View style={s.metricsGrid}>
                    <View style={s.metricCard}>
                      <Text style={s.metricValue}>{weatherData.waveHeight}</Text>
                      <Text style={s.metricLabel}>WAVE</Text>
                    </View>
                    <View style={s.metricCard}>
                      <Text style={s.metricValue}>{weatherData.windSpeed}</Text>
                      <Text style={s.metricLabel}>WIND</Text>
                    </View>
                    <View style={s.metricCard}>
                      <Text style={s.metricValue}>{weatherData.visibility} km</Text>
                      <Text style={s.metricLabel}>VIS</Text>
                    </View>
                    <View style={s.metricCard}>
                      <Text style={s.metricValue}>{weatherData.humidity}%</Text>
                      <Text style={s.metricLabel}>HUMIDITY</Text>
                    </View>
                    <View style={s.metricCard}>
                      <Text style={s.metricValue}>{weatherData.wind_direction}</Text>
                      <Text style={s.metricLabel}>DIR</Text>
                    </View>
                    <View style={s.metricCard}>
                      <Text style={s.metricValue}>{weatherData.pressure} hPa</Text>
                      <Text style={s.metricLabel}>HPA</Text>
                    </View>
                  </View>
                </View>

                {/* Recommendation */}
                <View style={[s.recommendationCard, { borderLeftColor: getSafetyColor(weatherData.safety_status) }]}>
                  <Text style={s.recommendationTitle}>
                    {weatherData.safety_status === 'Safe to sail' ? '✅ Safe to sail' : '⚠️ Caution'} — {selectedZone}
                  </Text>
                  <Text style={s.recommendationText}>
                    {weatherData.safety_recommendation || 'Wave <1m, wind <15kn. All boat types clear. — Met Dept Sri Lanka'}
                  </Text>
                </View>

                {/* 7-Day Forecast */}
                {weatherData.daily_forecast && weatherData.daily_forecast.length > 0 && (
                  <>
                    <View style={s.forecastHeader}>
                      <Text style={s.forecastTitle}>7-day forecast</Text>
                      <Text style={s.forecastFullLink}>Full ›</Text>
                    </View>
                    <View style={s.forecastContainer}>
                      {weatherData.daily_forecast.slice(0, 7).map((day, idx) => (
                        <View key={idx} style={s.forecastItem}>
                          <View style={s.forecastDayCol}>
                            <Text style={s.forecastDay}>{day.dayName}</Text>
                          </View>
                          <View style={s.forecastConditionCol}>
                            <Text style={s.forecastIcon}>{day.icon}</Text>
                            <Text style={s.forecastCondition}>{day.condition}</Text>
                          </View>
                          <View style={s.forecastWaveCol}>
                            <Text style={s.forecastWave}>{day.waveMin}-{day.waveMax}m</Text>
                          </View>
                          <View style={[s.forecastStatusCol, { backgroundColor: getSafetyBgColor(day.status) }]}>
                            <Text style={[s.forecastStatus, { color: getSafetyColor(day.status) }]}>
                              {day.statusShort}
                            </Text>
                          </View>
                        </View>
                      ))}
                    </View>
                  </>
                )}

                <View style={{ height: 40 }} />
              </>
            ) : (
              <Text style={s.errorText}>Failed to load weather data</Text>
            )}
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* Add Custom Location Modal */}
      <Modal
        visible={showAddLocation}
        animationType="slide"
        transparent={false}
        onRequestClose={() => setShowAddLocation(false)}
      >
        <SafeAreaView style={s.addLocationSafe}>
          <View style={s.addLocationHeader}>
            <TouchableOpacity onPress={() => setShowAddLocation(false)} disabled={addingLocation}>
              <Text style={s.addLocationClose}>✕</Text>
            </TouchableOpacity>
            <Text style={s.addLocationTitle}>Add Location</Text>
            <View style={{ width: 30 }} />
          </View>

          <ScrollView style={s.formScroll} showsVerticalScrollIndicator={false}>
            <View style={s.formContainer}>
              <Text style={s.formLabel}>Location Name *</Text>
              <TextInput
                placeholder="e.g., My Favorite Spot"
                value={newLocationName}
                onChangeText={setNewLocationName}
                style={s.input}
                editable={!addingLocation}
                placeholderTextColor="#aaa"
              />

              <Text style={s.formLabel}>Latitude *</Text>
              <TextInput
                placeholder="e.g., 6.9271"
                value={newLocationLat}
                onChangeText={setNewLocationLat}
                keyboardType="decimal-pad"
                style={s.input}
                editable={!addingLocation}
                placeholderTextColor="#aaa"
              />

              <Text style={s.formLabel}>Longitude *</Text>
              <TextInput
                placeholder="e.g., 80.7744"
                value={newLocationLon}
                onChangeText={setNewLocationLon}
                keyboardType="decimal-pad"
                style={s.input}
                editable={!addingLocation}
                placeholderTextColor="#aaa"
              />

              <Text style={s.helperText}>
                💡 Get coordinates from Google Maps or your GPS device
              </Text>

              <TouchableOpacity
                style={[s.submitBtn, addingLocation && s.submitBtnDisabled]}
                onPress={handleAddLocation}
                disabled={addingLocation}
              >
                {addingLocation ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <Text style={s.submitBtnText}>✓ Add Location</Text>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={s.cancelBtn}
                onPress={() => setShowAddLocation(false)}
                disabled={addingLocation}
              >
                <Text style={s.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </>
  );
}

const s = StyleSheet.create({
  weatherButton: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 14,
    marginBottom: 20,
    borderLeftWidth: 4,
    borderLeftColor: '#0ea5e9',
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 3,
  },
  weatherButtonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  weatherButtonIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#cffafe',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  weatherButtonIcon: {
    fontSize: 22,
  },
  weatherButtonTextBox: {
    flex: 1,
  },
  weatherButtonTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0d1b2a',
    marginBottom: 2,
  },
  weatherButtonSubtitle: {
    fontSize: 12,
    color: '#6b7f90',
  },
  weatherButtonArrow: {
    fontSize: 18,
    color: '#0ea5e9',
    fontWeight: '700',
  },

  // Modal Styles
  modalSafe: {
    flex: 1,
    backgroundColor: '#f0f4f8',
  },
  modalScroll: {
    flex: 1,
    paddingHorizontal: 18,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 16,
    marginBottom: 16,
  },
  modalClose: {
    fontSize: 24,
    color: '#0d1b2a',
    fontWeight: '700',
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0d1b2a',
  },

  // Zone Selector
  zoneScroll: {
    marginBottom: 20,
  },
  zoneTag: {
    backgroundColor: '#fff',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginRight: 8,
    borderWidth: 1,
    borderColor: '#d7e7fe',
  },
  zoneTagActive: {
    backgroundColor: '#0ea5e9',
    borderColor: '#0ea5e9',
  },
  zoneTagText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0d1b2a',
  },
  zoneTagTextActive: {
    color: '#fff',
  },

  // Loading
  loadingContainer: {
    height: 300,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    fontSize: 14,
    color: '#6b7f90',
    marginTop: 12,
  },

  // Main Weather Card
  mainWeatherCard: {
    backgroundColor: '#1a7fc4',
    borderRadius: 20,
    padding: 24,
    marginBottom: 20,
    shadowColor: '#1a7fc4',
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 5,
  },
  mainZoneLabel: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.75)',
    marginBottom: 8,
  },
  mainWeatherRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  mainCondition: {
    fontSize: 24,
    fontWeight: '900',
    color: '#fff',
    marginBottom: 4,
  },
  mainDescription: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.8)',
  },
  mainTemp: {
    fontSize: 48,
    fontWeight: '900',
    color: '#fff',
  },
  tempUnit: {
    fontSize: 20,
  },

  // Safety Advisory
  safetyAdvisory: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#d1fae5',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginBottom: 18,
  },
  safetyIcon: {
    fontSize: 18,
    marginRight: 10,
  },
  safetyText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#17a97a',
  },

  // Metrics Grid
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  metricCard: {
    width: '31%',
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricValue: {
    fontSize: 16,
    fontWeight: '800',
    color: '#fff',
    marginBottom: 4,
  },
  metricLabel: {
    fontSize: 10,
    color: 'rgba(255,255,255,0.7)',
    fontWeight: '700',
  },

  // Recommendation Card
  recommendationCard: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 16,
    borderLeftWidth: 4,
    borderLeftColor: '#17a97a',
    marginBottom: 20,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  recommendationTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0d1b2a',
    marginBottom: 6,
  },
  recommendationText: {
    fontSize: 12,
    color: '#6b7f90',
    lineHeight: 18,
  },

  // 7-Day Forecast
  forecastHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  forecastTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0d1b2a',
  },
  forecastFullLink: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1a7fc4',
  },
  forecastContainer: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 12,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  forecastItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f4f8',
  },
  forecastDayCol: {
    width: 50,
  },
  forecastDay: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0d1b2a',
  },
  forecastConditionCol: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  forecastIcon: {
    fontSize: 16,
  },
  forecastCondition: {
    fontSize: 12,
    color: '#6b7f90',
    maxWidth: 80,
  },
  forecastWaveCol: {
    width: 70,
    alignItems: 'flex-end',
  },
  forecastWave: {
    fontSize: 12,
    fontWeight: '600',
    color: '#374858',
  },
  forecastStatusCol: {
    marginLeft: 10,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  forecastStatus: {
    fontSize: 11,
    fontWeight: '700',
  },

  // Error
  errorText: {
    fontSize: 14,
    color: '#ef4444',
    textAlign: 'center',
    marginTop: 40,
  },

  // Add Location Button (separate button below zones)
  addLocationButton: {
    backgroundColor: 'rgba(14, 165, 233, 0.1)',
    borderWidth: 2,
    borderColor: '#0ea5e9',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
    marginBottom: 20,
  },
  addLocationButtonIcon: {
    fontSize: 18,
    marginRight: 10,
  },
  addLocationButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0ea5e9',
  },

  // Add Location Form Modal
  addLocationSafe: {
    flex: 1,
    backgroundColor: '#f0f4f8',
  },
  addLocationHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#d7e7fe',
  },
  addLocationClose: {
    fontSize: 24,
    color: '#0d1b2a',
    fontWeight: '700',
  },
  addLocationTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0d1b2a',
  },
  formScroll: {
    flex: 1,
    paddingHorizontal: 18,
  },
  formContainer: {
    paddingVertical: 20,
  },
  formLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0d1b2a',
    marginTop: 16,
    marginBottom: 8,
  },
  input: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#d7e7fe',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: '#0d1b2a',
    fontWeight: '500',
  },
  helperText: {
    fontSize: 12,
    color: '#6b7f90',
    marginTop: 12,
    marginBottom: 20,
    fontStyle: 'italic',
  },
  submitBtn: {
    backgroundColor: '#0ea5e9',
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 20,
    marginBottom: 12,
  },
  submitBtnDisabled: {
    opacity: 0.7,
  },
  submitBtnText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
  },
  cancelBtn: {
    backgroundColor: '#f3f4f6',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#d7e7fe',
  },
  cancelBtnText: {
    color: '#6b7f90',
    fontSize: 14,
    fontWeight: '700',
  },
});
