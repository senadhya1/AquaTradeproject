import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
  Animated,
  StatusBar,
} from 'react-native';
import API_CONFIG from '../config';

const API_URL = API_CONFIG.BASE_URL;

export default function LoginScreen({ navigation }) {
  const [role, setRole] = useState('fisherman');
  const [credential, setCredential] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const slideAnim = useRef(new Animated.Value(0)).current;

  const selectRole = (selected) => {
    setRole(selected);
    Animated.spring(slideAnim, {
      toValue: selected === 'fisherman' ? 0 : 1,
      useNativeDriver: false,
      friction: 6,
    }).start();
  };

  const handleLogin = async () => {
    if (!credential.trim() || !password.trim()) {
      Alert.alert('Missing fields', 'Please enter your mobile / email and password.');
      return;
    }

    setLoading(true);
    try {
      const loginUrl = `${API_URL}/api/login`;
      console.log('Login request URL:', loginUrl);

      const response = await fetch(loginUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential: credential.trim(), password, role }),
      });

      const data = await response.json();
      console.log('Login Response:', data);

      if (data.success) {
        console.log('✅ Login successful, user data:', data.user);
        console.log('Avatar URL:', data.user?.avatar);
        if (data.user.role === 'fisherman') {
          navigation.replace('FishermanHome', { user: data.user });
        } else {
          navigation.replace('BuyerHome', { user: data.user });
        }
      } else {
        Alert.alert('Login Failed', data.message || 'Invalid credentials');
      }
    } catch (err) {
      console.error('Login Error:', err);
      Alert.alert('Connection Error', 'Could not reach the server. Make sure the backend is running at ' + API_URL);
    } finally {
      setLoading(false);
    }
  };

  const pillLeft = slideAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['2%', '50%'],
  });

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <StatusBar barStyle="dark-content" backgroundColor="#e8eef4" />
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* ── Logo ── */}
        <View style={styles.logoWrap}>
          <View style={styles.logoBox}>
            <Text style={styles.logoEmoji}>🐟</Text>
          </View>
          <Text style={styles.appName}>AquaTrade</Text>
          <Text style={styles.tagline}>Sri Lanka's fishermen marketplace</Text>
        </View>

        {/* ── Role Switcher ── */}
        <View style={styles.card}>
          <Text style={styles.iAmLabel}>I AM A</Text>
          <View style={styles.roleWrap}>
            <Animated.View style={[styles.rolePill, { left: pillLeft }]} />

            <TouchableOpacity
              style={styles.roleBtn}
              onPress={() => selectRole('fisherman')}
              activeOpacity={0.8}
            >
              <Text style={styles.roleIcon}>🎣</Text>
              <Text style={[styles.roleText, role === 'fisherman' && styles.roleTextActive]}>
                Fisherman
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.roleBtn}
              onPress={() => selectRole('buyer')}
              activeOpacity={0.8}
            >
              <Text style={styles.roleIcon}>🛒</Text>
              <Text style={[styles.roleText, role === 'buyer' && styles.roleTextActive]}>
                Buyer
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* ── Login Form ── */}
        <View style={[styles.card, styles.formCard]}>
          <Text style={styles.welcomeTitle}>Welcome back</Text>
          <Text style={styles.welcomeSub}>Sign in to your account</Text>

          {/* Credential input */}
          <Text style={styles.inputLabel}>Mobile number or email</Text>
          <View style={styles.inputWrap}>
            <Text style={styles.inputIcon}>📱</Text>
            <TextInput
              style={styles.input}
              placeholder="+94 77 123 4567"
              placeholderTextColor="#aab4be"
              value={credential}
              onChangeText={setCredential}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>

          {/* Password input */}
          <Text style={styles.inputLabel}>Password</Text>
          <View style={styles.inputWrap}>
            <Text style={styles.inputIcon}>🔒</Text>
            <TextInput
              style={styles.input}
              placeholder="••••••••"
              placeholderTextColor="#aab4be"
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
            />
            <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={styles.eyeBtn}>
              <Text style={styles.eyeIcon}>{showPassword ? '🙈' : '👁️'}</Text>
            </TouchableOpacity>
          </View>

          {/* Forgot password */}
          <TouchableOpacity
            style={styles.forgotWrap}
            onPress={() => Alert.alert('Forgot Password', 'Feature coming soon.')}
          >
            <Text style={styles.forgotText}>Forgot password?</Text>
          </TouchableOpacity>

          {/* Sign in button */}
          <TouchableOpacity
            style={[styles.signInBtn, loading && styles.signInBtnDisabled]}
            onPress={handleLogin}
            activeOpacity={0.85}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.signInBtnText}>
                Sign in as {role === 'fisherman' ? 'Fisherman' : 'Buyer'} →
              </Text>
            )}
          </TouchableOpacity>

          {/* Divider */}
          <View style={styles.dividerRow}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>or</Text>
            <View style={styles.dividerLine} />
          </View>

          {/* Create account */}
          <TouchableOpacity
            style={styles.createBtn}
            onPress={() => navigation.navigate('Register')}
            activeOpacity={0.8}
          >
            <Text style={styles.createBtnText}>Create a new account</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.bottomPadding} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const BLUE = '#1a7fc4';

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#e8eef4' },
  scroll: { flexGrow: 1, alignItems: 'center', paddingTop: 60, paddingHorizontal: 20 },

  logoWrap:  { alignItems: 'center', marginBottom: 24 },
  logoBox:   { width: 80, height: 80, borderRadius: 20, backgroundColor: BLUE, alignItems: 'center', justifyContent: 'center', marginBottom: 12, shadowColor: BLUE, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.35, shadowRadius: 16, elevation: 8 },
  logoEmoji: { fontSize: 36 },
  appName:   { fontSize: 30, fontWeight: '900', color: '#0d1b2a', letterSpacing: -0.5 },
  tagline:   { fontSize: 14, color: '#6b7f90', marginTop: 4 },

  card:     { width: '100%', backgroundColor: '#fff', borderRadius: 18, padding: 16, marginBottom: 16, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.07, shadowRadius: 10, elevation: 3 },
  formCard: { padding: 24 },

  iAmLabel: { fontSize: 11, fontWeight: '700', color: '#9aa8b4', letterSpacing: 1.2, marginBottom: 10 },
  roleWrap: { flexDirection: 'row', backgroundColor: '#f0f4f8', borderRadius: 12, padding: 4, position: 'relative', height: 52 },
  rolePill: { position: 'absolute', top: 4, width: '48%', height: 44, backgroundColor: '#fff', borderRadius: 10, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.1, shadowRadius: 4, elevation: 2 },
  roleBtn:  { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, zIndex: 1 },
  roleIcon: { fontSize: 16 },
  roleText: { fontSize: 15, fontWeight: '600', color: '#7a8e9a' },
  roleTextActive: { color: BLUE },

  welcomeTitle: { fontSize: 24, fontWeight: '800', color: '#0d1b2a', marginBottom: 4 },
  welcomeSub:   { fontSize: 14, color: '#6b7f90', marginBottom: 24 },
  inputLabel:   { fontSize: 13, fontWeight: '600', color: '#a7bacb', marginBottom: 8 },
  inputWrap:    { flexDirection: 'row', alignItems: 'center', backgroundColor: '#f0f4f8', borderRadius: 12, marginBottom: 16, paddingHorizontal: 14, height: 54 },
  inputIcon:    { fontSize: 18, marginRight: 10 },
  input:        { flex: 1, color: '#1a1a2e', fontSize: 16, fontWeight: '500' },
  eyeBtn:       { padding: 6 },
  eyeIcon:      { fontSize: 18 },

  forgotWrap: { alignItems: 'flex-end', marginBottom: 20 },
  forgotText: { color: BLUE, fontSize: 13, fontWeight: '600' },

  signInBtn:         { backgroundColor: BLUE, borderRadius: 14, height: 56, alignItems: 'center', justifyContent: 'center', shadowColor: BLUE, shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.35, shadowRadius: 12, elevation: 6 },
  signInBtnDisabled: { opacity: 0.7 },
  signInBtnText:     { color: '#fff', fontSize: 16, fontWeight: '700', letterSpacing: 0.3 },

  dividerRow:  { flexDirection: 'row', alignItems: 'center', marginVertical: 16 },
  dividerLine: { flex: 1, height: 1, backgroundColor: '#e5eaef' },
  dividerText: { marginHorizontal: 12, color: '#9aa8b4', fontSize: 13 },

  createBtn:     { backgroundColor: '#f0f4f8', borderRadius: 14, height: 54, alignItems: 'center', justifyContent: 'center' },
  createBtnText: { color: '#374858', fontSize: 15, fontWeight: '600' },

  bottomPadding: { height: 40 },
});