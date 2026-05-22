import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ActivityIndicator } from 'react-native';
import { fetchWeatherData } from '../services/weatherService';

const ZONE_COORDS = {
  Colombo: { lat: 6.9271, lon: 79.8612 },
  Negombo: { lat: 7.2083, lon: 79.8358 },
  Galle: { lat: 6.0535, lon: 80.2210 },
  Trincomalee: { lat: 8.5860, lon: 81.2152 },
  Hambantota: { lat: 6.1240, lon: 81.1180 },
};

export default function MarineWeatherCard({ zone = 'Colombo', coords = null }) {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      setLoading(true);
      try {
        // Prefer explicit coords prop, then zone mapping, then fallback to Colombo coords.
        let coordsToUse = null;
        if (coords && typeof coords === 'object' && coords.lat && coords.lon) {
          coordsToUse = coords;
        } else if (zone && typeof zone === 'object' && zone.lat && zone.lon) {
          coordsToUse = zone;
        } else if (zone && typeof zone === 'string' && ZONE_COORDS[zone]) {
          coordsToUse = ZONE_COORDS[zone];
        } else {
          coordsToUse = ZONE_COORDS['Colombo'];
        }

        // Always pass coordinates to avoid triggering device location permission dialog
        const w = await fetchWeatherData(coordsToUse);
        if (mounted) {
          setData(w);
          setError(null);
        }
      } catch (err) {
        if (mounted) setError(err.message || 'Failed to load');
      } finally {
        if (mounted) setLoading(false);
      }
    };

    load();
    return () => { mounted = false; };
  }, [zone, coords]);

  if (loading) {
    return (
      <View style={styles.cardLoading}>
        <ActivityIndicator size="small" color="#17a97a" />
      </View>
    );
  }

  if (error || !data) {
    return (
      <View style={styles.cardError}>
        <Text style={styles.locationText}>{zone}</Text>
        <Text style={styles.tempText}>N/A</Text>
      </View>
    );
  }

  return (
    <View style={styles.card}>
      <View style={styles.topRow}>
        <View>
          <Text style={styles.locationText}>{zone}</Text>
          <Text style={styles.descText}>{data.safety_status} — {data.description}</Text>
        </View>
        <Text style={styles.tempText}>{data.temperature.replace('°C','')}°C</Text>
      </View>

      <View style={styles.metricsRow}>
        <View style={styles.metricCol}>
          <Text style={styles.metricValue}>{data.waveHeight}</Text>
          <Text style={styles.metricLabel}>Wave</Text>
        </View>

        <View style={styles.metricCol}>
          <Text style={styles.metricValue}>{data.windSpeed}</Text>
          <Text style={styles.metricLabel}>Wind</Text>
        </View>

        <View style={styles.metricCol}>
          <Text style={styles.metricValue}>{data.visibility}</Text>
          <Text style={styles.metricLabel}>Vis</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#e6f9f2',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
  },
  cardLoading: {
    backgroundColor: '#e6f9f2',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    alignItems: 'center',
  },
  cardError: {
    backgroundColor: '#fff5f5',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  locationText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0f3d2e',
  },
  descText: {
    fontSize: 12,
    color: '#2f6f5a',
  },
  tempText: {
    fontSize: 36,
    fontWeight: '800',
    color: '#0f3d2e',
  },
  metricsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  metricCol: { alignItems: 'center', flex: 1 },
  metricValue: { fontSize: 16, fontWeight: '800', color: '#0f3d2e' },
  metricLabel: { fontSize: 12, color: '#2f6f5a', marginTop: 6 },
});
