import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
  SafeAreaView, StatusBar, Modal, TextInput,
  ActivityIndicator, Alert, Switch, Image,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import API_CONFIG from '../config';

const API_URL = API_CONFIG.BASE_URL;

const ZONES = [
  'Negombo','Chilaw','Colombo','Galle','Trincomalee',
  'Jaffna','Batticaloa','Matara','Hambantota','Puttalam',
];

export default function ProfileScreen({ route, navigation }) {
  const userParam = route?.params?.user || {};

  // ── State ──────────────────────────────────────────────────────────────────
  const [profile, setProfile]               = useState({ ...userParam });
  const [loading, setLoading]               = useState(true);
  const [editVisible, setEditVisible]       = useState(false);
  const [editName, setEditName]             = useState('');
  const [editEmail, setEditEmail]           = useState('');
  const [editMobile, setEditMobile]         = useState('');
  const [editZone, setEditZone]             = useState('');
  const [zoneDropOpen, setZoneDropOpen]     = useState(false);
  const [saving, setSaving]                 = useState(false);
  const [signOutVisible, setSignOutVisible] = useState(false);

  // Notification toggles (local state)
  const [pushNotif, setPushNotif]     = useState(true);
  const [weatherAlert, setWeatherAlert] = useState(true);
  const [followersCount, setFollowersCount] = useState(0);
  const [uploadingImage, setUploadingImage] = useState(false);

  // ── Fetch real profile from DB ─────────────────────────────────────────────
  useEffect(() => {
    if (!userParam.id) { setLoading(false); return; }
    fetch(`${API_URL}/api/user/${userParam.id}`)
      .then(r => r.json())
      .then(data => { 
        if (data.success) {
          const user = data.user;
          // Convert relative avatar path to full URL
          if (user.avatar && !user.avatar.startsWith('http')) {
            user.avatar = `${API_URL}${user.avatar}`;
          }
          setProfile(user);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
    
    // Fetch followers count if buyer
    if (userParam.role === 'buyer') {
      fetch(`${API_URL}/api/buyer/${userParam.id}/following`)
        .then(r => r.json())
        .then(data => {
          if (data.success && data.following) {
            setFollowersCount(data.following.length);
          }
        })
        .catch(() => setFollowersCount(0));
    }
  }, []);

  // ── Initials ───────────────────────────────────────────────────────────────
  const initials = (profile.name || 'U')
    .split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);

  // ── Member since from created_at or fallback ───────────────────────────────
  const memberSince = profile.created_at
    ? new Date(profile.created_at).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
    : 'Mar 2023';

  // ── Edit modal ─────────────────────────────────────────────────────────────
  const openEdit = () => {
    setEditName(profile.name   || '');
    setEditEmail(profile.email || '');
    setEditMobile(profile.mobile || '');
    setEditZone(profile.zone   || '');
    setZoneDropOpen(false);
    setEditVisible(true);
  };

  const handleSave = async () => {
    if (!editName.trim()) { Alert.alert('Error', 'Name cannot be empty.'); return; }
    setSaving(true);
    try {
      const res  = await fetch(`${API_URL}/api/user/${profile.id}`, {
        method:  'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: editName.trim(), email: editEmail.trim(), mobile: editMobile.trim(), zone: editZone }),
      });
      const data = await res.json();
      if (data.success) {
        setProfile(p => ({ ...p, name: editName.trim(), email: editEmail.trim(), mobile: editMobile.trim(), zone: editZone }));
        setEditVisible(false);
        Alert.alert('Saved ✅', 'Profile updated successfully.');
      } else {
        Alert.alert('Error', data.message || 'Update failed.');
      }
    } catch {
      Alert.alert('Error', 'Could not connect to server.');
    } finally {
      setSaving(false);
    }
  };

  // ── Sign out ───────────────────────────────────────────────────────────────
  const handleSignOut = () => {
    setSignOutVisible(false);
    navigation.replace('Login');
  };

  // ── Handle profile image upload ────────────────────────────────────────────
  const handleUploadProfileImage = async () => {
    try {
      // Request permission first
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission needed', 'Please grant permission to access your photo library.');
        return;
      }

      // Launch image picker
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });

      if (result.canceled) {
        return;
      }

      if (!result.assets || result.assets.length === 0) {
        return;
      }

      const asset = result.assets[0];
      setUploadingImage(true);

      try {
        const formData = new FormData();
        formData.append('file', {
          uri: asset.uri,
          type: asset.type || 'image/jpeg',
          name: asset.fileName || `profile_${Date.now()}.jpg`,
        });
        formData.append('userId', profile.id);

        const res = await fetch(`${API_URL}/api/user/${profile.id}/upload-avatar`, {
          method: 'POST',
          body: formData,
        });

        const data = await res.json();
        if (data.success) {
          // Convert relative avatar path to full URL
          let avatarUrl = data.avatar;
          if (avatarUrl && !avatarUrl.startsWith('http')) {
            avatarUrl = `${API_URL}${avatarUrl}`;
          }
          setProfile(p => ({ ...p, avatar: avatarUrl }));
          Alert.alert('Success ✅', 'Profile image updated successfully!');
        } else {
          Alert.alert('Error', data.message || 'Upload failed.');
        }
      } catch (err) {
        console.error('Upload error:', err);
        Alert.alert('Error', 'Could not upload image.');
      } finally {
        setUploadingImage(false);
      }
    } catch (err) {
      console.error('Image picker error:', err);
      Alert.alert('Error', 'Could not open image picker.');
    }
  };

  if (loading) {
    return (
      <View style={s.loadingWrap}>
        <ActivityIndicator size="large" color="#1a7fc4" />
      </View>
    );
  }

  return (
    <SafeAreaView style={s.safe}>
      <StatusBar barStyle="dark-content" backgroundColor="#f0f4f8" />

      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>

        {/* ── Header ── */}
        <View style={s.header}>
          <Text style={s.headerTitle}>Profile</Text>
          <TouchableOpacity style={s.editBtn} onPress={openEdit}>
            <Text style={s.editBtnText}>✏️  Edit</Text>
          </TouchableOpacity>
        </View>

        {/* ── Identity card — ALL REAL DB DATA ── */}
        <View style={s.card}>
          <View style={s.identityRow}>
            <TouchableOpacity 
              style={s.avatarWrap}
              onPress={handleUploadProfileImage}
              disabled={uploadingImage}
              activeOpacity={0.7}
            >
              <View style={s.avatar}>
                {profile.avatar ? (
                  <Image 
                    source={{ uri: profile.avatar }} 
                    style={s.avatarImage}
                  />
                ) : (
                  <Text style={s.avatarText}>{initials}</Text>
                )}
              </View>
              <View style={s.uploadBadge}>
                <Text style={s.uploadBadgeIcon}>📷</Text>
              </View>
              {profile.verified === 1 && (
                <View style={s.verifiedBadge}>
                  <Text style={s.verifiedTick}>✓</Text>
                </View>
              )}
              {uploadingImage && (
                <View style={s.uploadingOverlay}>
                  <ActivityIndicator size="small" color="#fff" />
                </View>
              )}
            </TouchableOpacity>
            <View style={s.identityInfo}>
              {/* REAL: name from DB */}
              <Text style={s.profileName}>{profile.name}</Text>
              <View style={s.roleChip}>
                {/* REAL: role & zone from DB */}
                <Text style={s.roleChipText}>
                  {profile.role === 'buyer' ? '🛒 Buyer' : '🎣 Fisherman'} · {profile.zone || '—'}
                </Text>
              </View>
              {/* Rating removed per request */}
            </View>
          </View>
          <View style={s.contactRow}>
            <View style={s.contactChip}>
              <Text style={s.contactIcon}>📱</Text>
              {/* REAL: mobile from DB */}
              <Text style={s.contactText}>{profile.mobile || '—'}</Text>
            </View>
            <View style={s.contactChip}>
              <Text style={s.contactIcon}>✉️</Text>
              {/* REAL: email from DB */}
              <Text style={s.contactText} numberOfLines={1}>{profile.email || '—'}</Text>
            </View>
          </View>
        </View>

        {/* ── Stats grid — My followers & Member since ── */}
        <View style={s.statsGrid}>
          <View style={s.statCard}>
            <Text style={s.statEmoji}>👥</Text>
            <Text style={[s.statValue, { color: '#1a7fc4' }]}>{followersCount}</Text>
            <Text style={s.statLabel}>My followers</Text>
          </View>
          <View style={s.statCard}>
            <Text style={s.statEmoji}>📅</Text>
            <Text style={[s.statValue, { color: '#1a7fc4', fontSize: 15 }]}>{memberSince}</Text>
            <Text style={s.statLabel}>Member since</Text>
          </View>
        </View>

        {/* ── Boat details — REAL DB DATA ── */}
        <View style={s.sectionHeader}>
          <Text style={s.sectionTitle}>Boat details</Text>
          {profile.verified === 1 && (
            <View style={s.verifiedChip}>
              <Text style={s.verifiedChipText}>✓ Verified</Text>
            </View>
          )}
        </View>

        <View style={s.card}>
          {[
            // REAL: boat_id from DB (used as Registration ID)
            { icon: '🪪', label: 'Registration ID', value: profile.boat_id || '—' },
            // REAL: zone from DB
            { icon: '📍', label: 'Home zone',       value: profile.zone ? profile.zone + ' Sea Zone' : '—' },
            // REAL: nic from DB
            { icon: '🆔', label: 'NIC number',      value: profile.nic   || '—' },
            // REAL: mobile from DB
            { icon: '📱', label: 'Mobile',           value: profile.mobile || '—' },
          ].map((item, i, arr) => (
            <View key={i} style={[s.boatRow, i < arr.length - 1 && s.boatRowBorder]}>
              <View style={s.boatIconWrap}>
                <Text style={s.boatIcon}>{item.icon}</Text>
              </View>
              <View>
                <Text style={s.boatLabel}>{item.label}</Text>
                <Text style={s.boatValue}>{item.value}</Text>
              </View>
            </View>
          ))}
        </View>

        {/* ── Notifications ── */}
        <Text style={s.sectionTitle}>Notifications</Text>
        <View style={[s.card, { marginTop: 10 }]}>
          {[
            { icon: '🔔', label: 'Push notifications',  sub: 'Orders, bids & weather alerts', value: pushNotif,    set: setPushNotif },
            { icon: '🌤️', label: 'Weather alerts',      sub: 'Daily sea condition updates',   value: weatherAlert, set: setWeatherAlert },
          ].map((item, i, arr) => (
            <View key={i} style={[s.settingRow, i < arr.length - 1 && s.settingRowBorder]}>
              <View style={s.settingIconWrap}>
                <Text style={s.settingIcon}>{item.icon}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.settingLabel}>{item.label}</Text>
                <Text style={s.settingSub}>{item.sub}</Text>
              </View>
              <Switch
                value={item.value}
                onValueChange={item.set}
                trackColor={{ false: '#dde4ea', true: '#1a7fc4' }}
                thumbColor="#fff"
              />
            </View>
          ))}
        </View>

        {/* ── More ── */}
        <Text style={[s.sectionTitle, { marginTop: 20 }]}>More</Text>
        <View style={[s.card, { marginTop: 10 }]}>
          {[
            { icon: '🌐', label: 'Language',          sub: 'English (Default)' },
            { icon: '🔒', label: 'Privacy & security', sub: 'Manage your data' },
            { icon: '💬', label: 'Help & support',     sub: 'Chat, FAQ, call us' },
            { icon: 'ℹ️', label: 'About AquaTrade',    sub: 'Version 2.1.0' },
          ].map((item, i, arr) => (
            <TouchableOpacity
              key={i}
              style={[s.settingRow, i < arr.length - 1 && s.settingRowBorder]}
              onPress={() => Alert.alert(item.label, 'Coming soon.')}
              activeOpacity={0.7}
            >
              <View style={s.settingIconWrap}>
                <Text style={s.settingIcon}>{item.icon}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.settingLabel}>{item.label}</Text>
                <Text style={s.settingSub}>{item.sub}</Text>
              </View>
              <Text style={s.chevron}>›</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* ── Member banner ── */}
        <View style={s.memberBanner}>
          <Text style={s.memberBannerIcon}>🎣</Text>
          <View style={{ flex: 1 }}>
            <Text style={s.memberBannerTitle}>AquaTrade member since {memberSince}</Text>
            <Text style={s.memberBannerSub}>Thank you for being part of our fishermen community</Text>
          </View>
        </View>

        {/* ── Sign out ── */}
        <TouchableOpacity style={s.signOutBtn} onPress={() => setSignOutVisible(true)}>
          <Text style={s.signOutEmoji}>👋</Text>
          <Text style={s.signOutText}>Sign out</Text>
        </TouchableOpacity>

        <Text style={s.footer}>AquaTrade v2.1.0 · Made with ❤️ for Sri Lankan fishermen</Text>

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* ══════════ EDIT PROFILE MODAL ══════════ */}
      <Modal visible={editVisible} animationType="slide" transparent onRequestClose={() => setEditVisible(false)}>
        <View style={m.overlay}>
          <View style={m.sheet}>
            <View style={m.handle} />
            <View style={m.header}>
              <Text style={m.title}>Edit profile</Text>
              <TouchableOpacity style={m.closeBtn} onPress={() => setEditVisible(false)}>
                <Text style={m.closeText}>✕</Text>
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <Text style={m.label}>FULL NAME</Text>
              <View style={m.inputRow}>
                <Text style={m.inputIcon}>👤</Text>
                <TextInput style={m.input} value={editName} onChangeText={setEditName}
                  placeholder="Your full name" placeholderTextColor="#aab4be" />
              </View>

              <Text style={m.label}>EMAIL ADDRESS</Text>
              <View style={m.inputRow}>
                <Text style={m.inputIcon}>✉️</Text>
                <TextInput style={m.input} value={editEmail} onChangeText={setEditEmail}
                  placeholder="you@example.com" placeholderTextColor="#aab4be"
                  keyboardType="email-address" autoCapitalize="none" />
              </View>

              <Text style={m.label}>MOBILE NUMBER</Text>
              <View style={m.inputRow}>
                <Text style={m.inputIcon}>📱</Text>
                <TextInput style={m.input} value={editMobile} onChangeText={setEditMobile}
                  placeholder="0712345678" placeholderTextColor="#aab4be"
                  keyboardType="phone-pad" />
              </View>

              <Text style={m.label}>FISHING ZONE</Text>
              <TouchableOpacity
                style={[m.inputRow, m.dropTrigger, zoneDropOpen && m.dropTriggerOpen]}
                onPress={() => setZoneDropOpen(!zoneDropOpen)}
              >
                <Text style={m.inputIcon}>📍</Text>
                <Text style={[m.input, { color: editZone ? '#0d1b2a' : '#aab4be' }]}>
                  {editZone || 'Select zone'}
                </Text>
                <Text style={m.dropArrow}>{zoneDropOpen ? '▲' : '▼'}</Text>
              </TouchableOpacity>
              {zoneDropOpen && (
                <View style={m.dropList}>
                  {ZONES.map((z) => (
                    <TouchableOpacity key={z} style={m.dropItem}
                      onPress={() => { setEditZone(z); setZoneDropOpen(false); }}>
                      <Text style={[m.dropItemText, editZone === z && m.dropItemActive]}>
                        {z}{editZone === z ? ' ✓' : ''}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              <TouchableOpacity style={[m.saveBtn, saving && { opacity: 0.7 }]}
                onPress={handleSave} disabled={saving}>
                {saving
                  ? <ActivityIndicator color="#fff" />
                  : <Text style={m.saveBtnText}>Save changes</Text>}
              </TouchableOpacity>
              <View style={{ height: 30 }} />
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ══════════ SIGN OUT MODAL ══════════ */}
      <Modal visible={signOutVisible} animationType="fade" transparent onRequestClose={() => setSignOutVisible(false)}>
        <View style={so.overlay}>
          <View style={so.card}>
            <View style={so.iconWrap}>
              <Text style={so.iconEmoji}>👋</Text>
            </View>
            <Text style={so.title}>Sign out?</Text>
            <Text style={so.subtitle}>
              You'll need to sign back in to access{'\n'}your dashboard, listings and earnings.
            </Text>
            <TouchableOpacity style={so.confirmBtn} onPress={handleSignOut}>
              <Text style={so.confirmText}>Yes, sign out</Text>
            </TouchableOpacity>
            <TouchableOpacity style={so.cancelBtn} onPress={() => setSignOutVisible(false)}>
              <Text style={so.cancelText}>Stay signed in</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  safe:        { flex: 1, backgroundColor: '#f0f4f8' },
  scroll:      { paddingHorizontal: 18, paddingTop: 16 },
  loadingWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f0f4f8' },

  header:      { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 },
  headerTitle: { fontSize: 26, fontWeight: '900', color: '#0d1b2a' },
  editBtn:     { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 20, paddingHorizontal: 16, paddingVertical: 8, shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 6, elevation: 2 },
  editBtnText: { fontSize: 14, fontWeight: '700', color: '#374858' },

  card: { backgroundColor: '#fff', borderRadius: 18, padding: 18, marginBottom: 14, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 8, elevation: 2 },

  identityRow:   { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 16, gap: 14 },
  avatarWrap:    { position: 'relative' },
  avatar:        { width: 70, height: 70, borderRadius: 35, backgroundColor: '#1a7fc4', alignItems: 'center', justifyContent: 'center' },
  avatarText:    { fontSize: 26, fontWeight: '900', color: '#fff' },
  verifiedBadge: { position: 'absolute', bottom: 0, right: 0, width: 22, height: 22, borderRadius: 11, backgroundColor: '#17a97a', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#fff' },
  verifiedTick:  { color: '#fff', fontSize: 11, fontWeight: '900' },
  uploadBadge:   { position: 'absolute', bottom: -2, right: -2, width: 28, height: 28, borderRadius: 14, backgroundColor: '#1a7fc4', alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: '#fff', shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 4, elevation: 3 },
  uploadBadgeIcon: { fontSize: 14 },
  avatarImage:   { width: 70, height: 70, borderRadius: 35 },
  uploadingOverlay: { position: 'absolute', top: 0, left: 0, width: 70, height: 70, borderRadius: 35, backgroundColor: 'rgba(0, 0, 0, 0.4)', alignItems: 'center', justifyContent: 'center' },
  identityInfo:  { flex: 1, paddingTop: 4 },
  profileName:   { fontSize: 20, fontWeight: '800', color: '#0d1b2a', marginBottom: 6 },
  roleChip:      { backgroundColor: '#eff7ff', borderRadius: 20, paddingHorizontal: 10, paddingVertical: 4, alignSelf: 'flex-start', marginBottom: 6 },
  roleChipText:  { fontSize: 12, color: '#1a7fc4', fontWeight: '600' },
  rating:        { fontSize: 14, fontWeight: '700', color: '#0d1b2a' },
  ratingCount:   { fontWeight: '400', color: '#6b7f90' },
  contactRow:    { flexDirection: 'row', gap: 10 },
  contactChip:   { flex: 1, flexDirection: 'row', alignItems: 'center', backgroundColor: '#f4f7fa', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, gap: 8 },
  contactIcon:   { fontSize: 16 },
  contactText:   { fontSize: 13, color: '#374858', fontWeight: '500', flex: 1 },

  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 14 },
  statCard:  { width: '47.5%', backgroundColor: '#fff', borderRadius: 16, padding: 16, alignItems: 'center', shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 6, elevation: 2 },
  statEmoji: { fontSize: 26, marginBottom: 8 },
  statValue: { fontSize: 18, fontWeight: '800', marginBottom: 4 },
  statLabel: { fontSize: 12, color: '#6b7f90', textAlign: 'center' },

  sectionHeader:   { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  sectionTitle:    { fontSize: 18, fontWeight: '800', color: '#0d1b2a' },
  verifiedChip:    { backgroundColor: '#f0fdf7', borderRadius: 20, paddingHorizontal: 12, paddingVertical: 5, borderWidth: 1, borderColor: '#17a97a' },
  verifiedChipText:{ fontSize: 12, color: '#17a97a', fontWeight: '700' },

  boatRow:      { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14 },
  boatRowBorder:{ borderBottomWidth: 1, borderBottomColor: '#f0f4f8' },
  boatIconWrap: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#f4f7fa', alignItems: 'center', justifyContent: 'center' },
  boatIcon:     { fontSize: 18 },
  boatLabel:    { fontSize: 11, color: '#9aa8b4', fontWeight: '600', marginBottom: 3 },
  boatValue:    { fontSize: 15, fontWeight: '700', color: '#0d1b2a' },

  // Settings rows
  settingRow:       { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14 },
  settingRowBorder: { borderBottomWidth: 1, borderBottomColor: '#f0f4f8' },
  settingIconWrap:  { width: 40, height: 40, borderRadius: 20, backgroundColor: '#f4f7fa', alignItems: 'center', justifyContent: 'center' },
  settingIcon:      { fontSize: 18 },
  settingLabel:     { fontSize: 14, fontWeight: '700', color: '#0d1b2a', marginBottom: 2 },
  settingSub:       { fontSize: 12, color: '#6b7f90' },
  chevron:          { fontSize: 22, color: '#aab4be', fontWeight: '300' },

  // Member banner
  memberBanner:     { backgroundColor: '#eff7ff', borderRadius: 16, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14, borderWidth: 1, borderColor: '#cce4f7' },
  memberBannerIcon: { fontSize: 28 },
  memberBannerTitle:{ fontSize: 13, fontWeight: '700', color: '#1a7fc4', marginBottom: 3 },
  memberBannerSub:  { fontSize: 12, color: '#3b82b8', lineHeight: 17 },

  // Sign out
  signOutBtn:   { backgroundColor: '#fff5f5', borderRadius: 14, height: 56, alignItems: 'center', justifyContent: 'center', borderWidth: 0, flexDirection: 'row', gap: 8, marginBottom: 12 },
  signOutEmoji: { fontSize: 20 },
  signOutText:  { color: '#ef4444', fontSize: 16, fontWeight: '700' },

  footer: { textAlign: 'center', fontSize: 12, color: '#aab4be', marginBottom: 8 },
});

const m = StyleSheet.create({
  overlay:        { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'flex-end' },
  sheet:          { backgroundColor: '#fff', borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 24, maxHeight: '90%' },
  handle:         { width: 40, height: 4, backgroundColor: '#dde4ea', borderRadius: 2, alignSelf: 'center', marginBottom: 20 },
  header:         { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 },
  title:          { fontSize: 22, fontWeight: '800', color: '#0d1b2a' },
  closeBtn:       { width: 34, height: 34, borderRadius: 17, backgroundColor: '#f0f4f8', alignItems: 'center', justifyContent: 'center' },
  closeText:      { fontSize: 14, color: '#374858', fontWeight: '700' },
  label:          { fontSize: 11, fontWeight: '700', color: '#9aa8b4', letterSpacing: 1.1, marginBottom: 8 },
  inputRow:       { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1a1a2e', borderRadius: 12, paddingHorizontal: 14, height: 54, marginBottom: 18 },
  inputIcon:      { fontSize: 18, marginRight: 10 },
  input:          { flex: 1, color: '#fff', fontSize: 15, fontWeight: '500' },
  dropTrigger:    { borderWidth: 2, borderColor: '#1a7fc4', backgroundColor: '#fff', marginBottom: 0 },
  dropTriggerOpen:{ borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  dropArrow:      { color: '#1a7fc4', fontSize: 13, fontWeight: '700' },
  dropList:       { backgroundColor: '#fff', borderWidth: 2, borderTopWidth: 0, borderColor: '#1a7fc4', borderBottomLeftRadius: 12, borderBottomRightRadius: 12, marginBottom: 18, overflow: 'hidden' },
  dropItem:       { paddingHorizontal: 18, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: '#f0f4f8' },
  dropItemText:   { fontSize: 15, color: '#374858', fontWeight: '500' },
  dropItemActive: { color: '#1a7fc4', fontWeight: '700' },
  saveBtn:        { backgroundColor: '#1a7fc4', borderRadius: 14, height: 56, alignItems: 'center', justifyContent: 'center', marginTop: 8, shadowColor: '#1a7fc4', shadowOpacity: 0.3, shadowRadius: 10, elevation: 5 },
  saveBtnText:    { color: '#fff', fontSize: 16, fontWeight: '700' },
});

const so = StyleSheet.create({
  overlay:    { flex: 1, backgroundColor: 'rgba(50,55,65,0.7)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  card:       { backgroundColor: '#fff', borderRadius: 24, padding: 28, width: '100%', alignItems: 'center' },
  iconWrap:   { width: 80, height: 80, borderRadius: 40, backgroundColor: '#fff0f0', alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  iconEmoji:  { fontSize: 38 },
  title:      { fontSize: 24, fontWeight: '900', color: '#0d1b2a', marginBottom: 10 },
  subtitle:   { fontSize: 14, color: '#6b7f90', textAlign: 'center', lineHeight: 22, marginBottom: 24 },
  confirmBtn: { width: '100%', backgroundColor: '#ef4444', borderRadius: 14, height: 54, alignItems: 'center', justifyContent: 'center', marginBottom: 10, shadowColor: '#ef4444', shadowOpacity: 0.3, shadowRadius: 8, elevation: 4 },
  confirmText:{ color: '#fff', fontSize: 16, fontWeight: '700' },
  cancelBtn:  { width: '100%', backgroundColor: '#f0f4f8', borderRadius: 14, height: 54, alignItems: 'center', justifyContent: 'center' },
  cancelText: { color: '#374858', fontSize: 16, fontWeight: '600' },
});