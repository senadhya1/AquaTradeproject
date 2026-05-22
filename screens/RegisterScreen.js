import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  SafeAreaView,
  KeyboardAvoidingView,
  Platform,
  StatusBar,
  Modal,
  FlatList,
  ActivityIndicator,
  Alert,
} from 'react-native';
import API_CONFIG from '../config';

const API_URL = API_CONFIG.BASE_URL;

// ── Colour tokens (no external theme needed) ─────────────────────────────────
const C = {
  bg:        '#e8eef4',
  card:      '#ffffff',
  blue:      '#1a7fc4',
  blueDark:  '#155f96',
  dark:      '#0d1b2a',
  mid:       '#374858',
  muted:     '#6b7f90',
  dim:       '#aab4be',
  border:    '#dde4ea',
  inputBg:   '#f4f7fa',
  green:     '#17a97a',
  amber:     '#f59e0b',
  amberBg:   '#fffbeb',
};

export default function RegisterScreen({ navigation }) {
  const [step, setStep]                   = useState(1);
  const [role, setRole]                   = useState('fisherman');
  const [modalVisible, setModalVisible]   = useState(false);
  const [loading, setLoading]             = useState(false);
  const [zones, setZones]                 = useState([]);
  const [loadingZones, setLoadingZones]   = useState(true);
  const [connectionError, setConnectionError] = useState(false);
  const [showPassword, setShowPassword]   = useState(false);
  const [showConfirm, setShowConfirm]     = useState(false);

  const [form, setForm] = useState({
    fullName:        '',
    mobile:          '',
    nic:             '',
    zone:            '',
    email:           '',
    boatId:          '',
    password:        '',
    confirmPassword: '',
  });

  useEffect(() => { fetchZones(); }, []);

  const fetchZones = async () => {
    setLoadingZones(true);
    setConnectionError(false);
    try {
      const res = await fetch(`${API_URL}/api/zones`, { headers: { 'Content-Type': 'application/json' } });
      const data = await res.json();
      if (Array.isArray(data)) {
        setZones(data);
      } else {
        // Fallback: use Sri Lanka coastal zones if API not set up yet
        setZones([
          { id: 1, name: 'Negombo',      region: 'Western' },
          { id: 2, name: 'Colombo',      region: 'Western' },
          { id: 3, name: 'Galle',        region: 'Southern' },
          { id: 4, name: 'Matara',       region: 'Southern' },
          { id: 5, name: 'Trincomalee',  region: 'Eastern' },
          { id: 6, name: 'Batticaloa',   region: 'Eastern' },
          { id: 7, name: 'Jaffna',       region: 'Northern' },
          { id: 8, name: 'Chilaw',       region: 'North Western' },
          { id: 9, name: 'Puttalam',     region: 'North Western' },
          { id: 10, name: 'Hambantota', region: 'Southern' },
        ]);
      }
    } catch {
      setConnectionError(true);
      // Use fallback zones so user can still register
      setZones([
        { id: 1, name: 'Negombo',      region: 'Western' },
        { id: 2, name: 'Colombo',      region: 'Western' },
        { id: 3, name: 'Galle',        region: 'Southern' },
        { id: 4, name: 'Matara',       region: 'Southern' },
        { id: 5, name: 'Trincomalee',  region: 'Eastern' },
        { id: 6, name: 'Batticaloa',   region: 'Eastern' },
        { id: 7, name: 'Jaffna',       region: 'Northern' },
        { id: 8, name: 'Chilaw',       region: 'North Western' },
        { id: 9, name: 'Puttalam',     region: 'North Western' },
        { id: 10, name: 'Hambantota',  region: 'Southern' },
      ]);
    } finally {
      setLoadingZones(false);
    }
  };

  const update = (key, val) => setForm(f => ({ ...f, [key]: val }));

  const validateStep1 = () => {
    if (!form.fullName.trim())  { Alert.alert('Error', 'Please enter your full name');    return false; }
    if (!form.mobile.trim())    { Alert.alert('Error', 'Please enter your mobile number'); return false; }
    if (!form.nic.trim())       { Alert.alert('Error', 'Please enter your NIC number');   return false; }
    if (role === 'fisherman' && !form.zone) { Alert.alert('Error', 'Please select your fishing zone'); return false; }
    return true;
  };

  const validateStep2 = () => {
    if (form.password.length < 6)              { Alert.alert('Error', 'Password must be at least 6 characters'); return false; }
    if (form.password !== form.confirmPassword) { Alert.alert('Error', 'Passwords do not match');                 return false; }
    return true;
  };

  const handleNext = () => { if (validateStep1()) setStep(2); };

  const handleRegister = async () => {
    if (!validateStep2()) return;
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName:  form.fullName,
          mobile:    form.mobile,
          nic:       form.nic,
          zone:      form.zone,
          email:     form.email || null,
          password:  form.password,
          role,
          boatId:    form.boatId || null,
        }),
      });
      const data = await res.json();
      if (data.success) {
        Alert.alert('Success 🎉', 'Account created! Please sign in.', [
          { text: 'OK', onPress: () => navigation.replace('Login') },
        ]);
      } else {
        Alert.alert('Error', data.message || 'Registration failed');
      }
    } catch {
      Alert.alert('Connection Error', `Cannot reach server at ${API_URL}\n\nMake sure backend is running.`);
    } finally {
      setLoading(false);
    }
  };

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <SafeAreaView style={s.safe}>
      <StatusBar barStyle="dark-content" backgroundColor={C.bg} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView
          contentContainerStyle={s.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >

          {/* ── Header ── */}
          <View style={s.header}>
            <TouchableOpacity
              style={s.backBtn}
              onPress={() => (step === 2 ? setStep(1) : navigation.goBack())}
            >
              <Text style={s.backIcon}>←</Text>
            </TouchableOpacity>
            <View>
              <Text style={s.headerTitle}>Create account</Text>
              <Text style={s.headerSub}>Step {step} of 2</Text>
            </View>
          </View>

          {/* ── Progress bar ── */}
          <View style={s.progressRow}>
            {['Your info', 'Account setup'].map((label, i) => (
              <View key={i} style={s.progressItem}>
                <View style={[s.progressDot, step > i && s.progressDotDone, step === i + 1 && s.progressDotActive]}>
                  {step > i + 1
                    ? <Text style={s.progressDotText}>✓</Text>
                    : <Text style={[s.progressDotText, step === i + 1 && s.progressDotTextActive]}>{i + 1}</Text>
                  }
                </View>
                <Text style={[s.progressLabel, step === i + 1 && s.progressLabelActive]}>{label}</Text>
                {i < 1 && <View style={[s.progressLine, step > 1 && s.progressLineDone]} />}
              </View>
            ))}
          </View>

          {/* ══════════════ STEP 1 ══════════════ */}
          {step === 1 && (
            <View style={s.card}>
              <Text style={s.sectionLabel}>I WANT TO</Text>

              {/* Role cards */}
              <View style={s.roleRow}>
                <TouchableOpacity
                  style={[s.roleCard, role === 'fisherman' && s.roleCardActive]}
                  onPress={() => setRole('fisherman')}
                  activeOpacity={0.8}
                >
                  <Text style={s.roleEmoji}>🎣</Text>
                  <Text style={[s.roleTitle, role === 'fisherman' && s.roleTitleActive]}>Sell fish</Text>
                  <Text style={[s.roleSub, role === 'fisherman' && s.roleSubActive]}>Fisherman</Text>
                  {role === 'fisherman' && <View style={s.roleCheck}><Text style={s.roleCheckText}>✓</Text></View>}
                </TouchableOpacity>

                <TouchableOpacity
                  style={[s.roleCard, role === 'buyer' && s.roleCardBuyer]}
                  onPress={() => setRole('buyer')}
                  activeOpacity={0.8}
                >
                  <Text style={s.roleEmoji}>🛒</Text>
                  <Text style={[s.roleTitle, role === 'buyer' && s.roleTitleBuyer]}>Buy fish</Text>
                  <Text style={[s.roleSub, role === 'buyer' && s.roleSubBuyer]}>Buyer</Text>
                  {role === 'buyer' && <View style={[s.roleCheck, s.roleCheckBuyer]}><Text style={s.roleCheckText}>✓</Text></View>}
                </TouchableOpacity>
              </View>

              <Text style={s.sectionLabel}>PERSONAL DETAILS</Text>

              {/* Full name */}
              <View style={s.field}>
                <Text style={s.label}>Full name</Text>
                <View style={s.inputRow}>
                  <Text style={s.fieldIcon}>👤</Text>
                  <TextInput style={s.input} value={form.fullName} onChangeText={v => update('fullName', v)}
                    placeholder="Prabhath Silva" placeholderTextColor={C.dim} />
                </View>
              </View>

              {/* Mobile */}
              <View style={s.field}>
                <Text style={s.label}>Mobile number</Text>
                <View style={s.inputRow}>
                  <Text style={s.fieldIcon}>📱</Text>
                  <TextInput style={s.input} value={form.mobile} onChangeText={v => update('mobile', v)}
                    placeholder="+94 77 123 4567" placeholderTextColor={C.dim} keyboardType="phone-pad" />
                </View>
              </View>

              {/* NIC */}
              <View style={s.field}>
                <Text style={s.label}>NIC number</Text>
                <View style={s.inputRow}>
                  <Text style={s.fieldIcon}>🪪</Text>
                  <TextInput style={s.input} value={form.nic} onChangeText={v => update('nic', v)}
                    placeholder="199012345678" placeholderTextColor={C.dim} />
                </View>
              </View>

              {/* Zone — fisherman only */}
              {role === 'fisherman' && (
                <View style={s.field}>
                  <Text style={s.label}>Fishing zone</Text>
                  <TouchableOpacity
                    style={s.inputRow}
                    onPress={() => zones.length > 0 && setModalVisible(true)}
                    activeOpacity={0.8}
                  >
                    <Text style={s.fieldIcon}>📍</Text>
                    <Text style={[s.input, !form.zone && { color: C.dim }]}>
                      {form.zone || (loadingZones ? 'Loading zones…' : 'Select your zone')}
                    </Text>
                    {loadingZones
                      ? <ActivityIndicator size="small" color={C.blue} />
                      : <Text style={{ color: C.muted, fontSize: 12 }}>▼</Text>
                    }
                  </TouchableOpacity>
                </View>
              )}

              {connectionError && (
                <TouchableOpacity style={s.retryBtn} onPress={fetchZones}>
                  <Text style={s.retryText}>↻  Retry connection</Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={[s.primaryBtn, loadingZones && { opacity: 0.6 }]}
                onPress={handleNext}
                activeOpacity={0.85}
                disabled={loadingZones}
              >
                <Text style={s.primaryBtnText}>Continue →</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* ══════════════ STEP 2 ══════════════ */}
          {step === 2 && (
            <View style={s.card}>
              <Text style={s.sectionLabel}>ACCOUNT SETUP</Text>

              {/* Email optional */}
              <View style={s.field}>
                <Text style={s.label}>Email <Text style={s.optional}>(optional)</Text></Text>
                <View style={s.inputRow}>
                  <Text style={s.fieldIcon}>✉️</Text>
                  <TextInput style={s.input} value={form.email} onChangeText={v => update('email', v)}
                    placeholder="you@example.com" placeholderTextColor={C.dim}
                    keyboardType="email-address" autoCapitalize="none" />
                </View>
              </View>

              {/* Boat ID — fisherman only */}
              {role === 'fisherman' && (
                <View style={s.field}>
                  <Text style={s.label}>Boat registration ID <Text style={s.optional}>(optional)</Text></Text>
                  <View style={s.inputRow}>
                    <Text style={s.fieldIcon}>⛵</Text>
                    <TextInput style={s.input} value={form.boatId} onChangeText={v => update('boatId', v)}
                      placeholder="BOAT001" placeholderTextColor={C.dim} autoCapitalize="characters" />
                  </View>
                </View>
              )}

              {/* Password */}
              <View style={s.field}>
                <Text style={s.label}>Password</Text>
                <View style={s.inputRow}>
                  <Text style={s.fieldIcon}>🔒</Text>
                  <TextInput style={s.input} value={form.password} onChangeText={v => update('password', v)}
                    placeholder="••••••••" placeholderTextColor={C.dim} secureTextEntry={!showPassword} />
                  <TouchableOpacity onPress={() => setShowPassword(!showPassword)}>
                    <Text style={{ fontSize: 16 }}>{showPassword ? '🙈' : '👁️'}</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Confirm Password */}
              <View style={s.field}>
                <Text style={s.label}>Confirm password</Text>
                <View style={s.inputRow}>
                  <Text style={s.fieldIcon}>🔒</Text>
                  <TextInput style={s.input} value={form.confirmPassword} onChangeText={v => update('confirmPassword', v)}
                    placeholder="••••••••" placeholderTextColor={C.dim} secureTextEntry={!showConfirm} />
                  <TouchableOpacity onPress={() => setShowConfirm(!showConfirm)}>
                    <Text style={{ fontSize: 16 }}>{showConfirm ? '🙈' : '👁️'}</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Fisherman verification notice */}
              {role === 'fisherman' && (
                <View style={s.noticeBox}>
                  <Text style={s.noticeIcon}>⏳</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={s.noticeTitle}>Fisherman verification</Text>
                    <Text style={s.noticeText}>
                      Your boat ID and NIC will be verified within 24 hours. You can still browse the marketplace meanwhile.
                    </Text>
                  </View>
                </View>
              )}

              {/* Create account button */}
              <TouchableOpacity
                style={[s.primaryBtn, loading && { opacity: 0.7 }]}
                onPress={handleRegister}
                activeOpacity={0.85}
                disabled={loading}
              >
                {loading
                  ? <ActivityIndicator color="#fff" />
                  : <Text style={s.primaryBtnText}>Create my account 🎉</Text>
                }
              </TouchableOpacity>
            </View>
          )}

          {/* Sign in link */}
          <View style={s.signInRow}>
            <Text style={s.signInText}>Already have an account?  </Text>
            <TouchableOpacity onPress={() => navigation.goBack()}>
              <Text style={s.signInLink}>Sign in</Text>
            </TouchableOpacity>
          </View>

          <View style={{ height: 40 }} />
        </ScrollView>
      </KeyboardAvoidingView>

      {/* ── Zone Picker Modal ── */}
      <Modal animationType="slide" transparent visible={modalVisible} onRequestClose={() => setModalVisible(false)}>
        <View style={s.modalOverlay}>
          <View style={s.modalSheet}>
            <View style={s.modalHandle} />
            <View style={s.modalHeader}>
              <Text style={s.modalTitle}>Select Fishing Zone</Text>
              <TouchableOpacity onPress={() => setModalVisible(false)} style={s.modalCloseBtn}>
                <Text style={s.modalCloseText}>✕</Text>
              </TouchableOpacity>
            </View>
            <FlatList
              data={zones}
              keyExtractor={item => item.id.toString()}
              showsVerticalScrollIndicator={false}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[s.zoneItem, form.zone === item.name && s.zoneItemSelected]}
                  onPress={() => { update('zone', item.name); setModalVisible(false); }}
                >
                  <View>
                    <Text style={[s.zoneName, form.zone === item.name && s.zoneNameSelected]}>{item.name}</Text>
                    <Text style={s.zoneRegion}>{item.region} Province</Text>
                  </View>
                  {form.zone === item.name && <Text style={s.zoneCheck}>✓</Text>}
                </TouchableOpacity>
              )}
            />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  safe:  { flex: 1, backgroundColor: '#e8eef4' },
  scroll: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 16 },

  // Header
  header:      { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 24 },
  backBtn:     { width: 40, height: 40, borderRadius: 12, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 6, elevation: 2 },
  backIcon:    { fontSize: 20, color: '#0d1b2a' },
  headerTitle: { fontSize: 22, fontWeight: '800', color: '#0d1b2a' },
  headerSub:   { fontSize: 13, color: '#6b7f90', marginTop: 2 },

  // Progress
  progressRow:         { flexDirection: 'row', alignItems: 'center', marginBottom: 20 },
  progressItem:        { flexDirection: 'row', alignItems: 'center', flex: 1 },
  progressDot:         { width: 28, height: 28, borderRadius: 14, backgroundColor: '#dde4ea', alignItems: 'center', justifyContent: 'center' },
  progressDotActive:   { backgroundColor: '#1a7fc4' },
  progressDotDone:     { backgroundColor: '#17a97a' },
  progressDotText:     { fontSize: 12, fontWeight: '700', color: '#6b7f90' },
  progressDotTextActive: { color: '#fff' },
  progressLabel:       { fontSize: 12, color: '#6b7f90', marginLeft: 6 },
  progressLabelActive: { color: '#1a7fc4', fontWeight: '700' },
  progressLine:        { flex: 1, height: 2, backgroundColor: '#dde4ea', marginHorizontal: 8 },
  progressLineDone:    { backgroundColor: '#17a97a' },

  // Card
  card: { backgroundColor: '#fff', borderRadius: 20, padding: 20, marginBottom: 16, shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 10, elevation: 3 },

  sectionLabel: { fontSize: 11, fontWeight: '700', color: '#9aa8b4', letterSpacing: 1.2, marginBottom: 12 },

  // Role cards
  roleRow:         { flexDirection: 'row', gap: 10, marginBottom: 24 },
  roleCard:        { flex: 1, borderRadius: 14, borderWidth: 2, borderColor: '#dde4ea', padding: 14, alignItems: 'center', position: 'relative', backgroundColor: '#f4f7fa' },
  roleCardActive:  { borderColor: '#1a7fc4', backgroundColor: '#eff7ff' },
  roleCardBuyer:   { borderColor: '#17a97a', backgroundColor: '#f0fdf7' },
  roleEmoji:       { fontSize: 28, marginBottom: 8 },
  roleTitle:       { fontSize: 15, fontWeight: '700', color: '#374858' },
  roleTitleActive: { color: '#1a7fc4' },
  roleTitleBuyer:  { color: '#17a97a' },
  roleSub:         { fontSize: 12, color: '#6b7f90', marginTop: 2 },
  roleSubActive:   { color: '#1a7fc4' },
  roleSubBuyer:    { color: '#17a97a' },
  roleCheck:       { position: 'absolute', top: 8, right: 8, width: 20, height: 20, borderRadius: 10, backgroundColor: '#1a7fc4', alignItems: 'center', justifyContent: 'center' },
  roleCheckBuyer:  { backgroundColor: '#17a97a' },
  roleCheckText:   { color: '#fff', fontSize: 11, fontWeight: '800' },

  // Fields
  field:     { marginBottom: 16 },
  label:     { fontSize: 13, fontWeight: '600', color: '#374858', marginBottom: 8 },
  optional:  { color: '#9aa8b4', fontWeight: '400' },
  inputRow:  { flexDirection: 'row', alignItems: 'center', backgroundColor: '#f4f7fa', borderRadius: 12, paddingHorizontal: 14, height: 52, borderWidth: 1, borderColor: '#dde4ea' },
  fieldIcon: { fontSize: 16, marginRight: 10 },
  input:     { flex: 1, fontSize: 15, color: '#0d1b2a' },

  // Buttons
  primaryBtn:     { backgroundColor: '#1a7fc4', borderRadius: 14, height: 56, alignItems: 'center', justifyContent: 'center', marginTop: 8, shadowColor: '#1a7fc4', shadowOpacity: 0.3, shadowRadius: 10, elevation: 5 },
  primaryBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  retryBtn:       { borderRadius: 12, borderWidth: 1, borderColor: '#1a7fc4', height: 46, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  retryText:      { color: '#1a7fc4', fontSize: 14, fontWeight: '600' },

  // Notice box
  noticeBox:   { flexDirection: 'row', backgroundColor: '#fffbeb', borderRadius: 12, padding: 14, marginBottom: 16, borderWidth: 1, borderColor: '#fde68a', gap: 10 },
  noticeIcon:  { fontSize: 20 },
  noticeTitle: { fontSize: 13, fontWeight: '700', color: '#92400e', marginBottom: 4 },
  noticeText:  { fontSize: 12, color: '#b45309', lineHeight: 18 },

  // Sign in row
  signInRow:  { flexDirection: 'row', justifyContent: 'center', marginTop: 8 },
  signInText: { color: '#6b7f90', fontSize: 14 },
  signInLink: { color: '#1a7fc4', fontSize: 14, fontWeight: '700' },

  // Modal
  modalOverlay:  { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  modalSheet:    { backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '75%', paddingBottom: 30 },
  modalHandle:   { width: 40, height: 4, backgroundColor: '#dde4ea', borderRadius: 2, alignSelf: 'center', marginTop: 12, marginBottom: 4 },
  modalHeader:   { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: '#f0f4f8' },
  modalTitle:    { fontSize: 17, fontWeight: '800', color: '#0d1b2a' },
  modalCloseBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#f0f4f8', alignItems: 'center', justifyContent: 'center' },
  modalCloseText:{ fontSize: 14, color: '#374858', fontWeight: '700' },

  zoneItem:         { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: '#f4f7fa' },
  zoneItemSelected: { backgroundColor: '#eff7ff' },
  zoneName:         { fontSize: 15, fontWeight: '600', color: '#0d1b2a' },
  zoneNameSelected: { color: '#1a7fc4' },
  zoneRegion:       { fontSize: 12, color: '#6b7f90', marginTop: 2 },
  zoneCheck:        { fontSize: 16, color: '#1a7fc4', fontWeight: '800' },
});