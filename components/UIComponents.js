import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { Colors, FontFamily, Spacing, Radius } from '../theme/colors';

// ─── Primary Button ────────────────────────────────────────────────
export const PrimaryButton = ({ label, onPress, loading, style }) => (
  <TouchableOpacity
    style={[styles.primaryBtn, style]}
    onPress={onPress}
    activeOpacity={0.85}
  >
    {loading ? (
      <ActivityIndicator color={Colors.bgPrimary} />
    ) : (
      <Text style={styles.primaryBtnText}>{label}</Text>
    )}
  </TouchableOpacity>
);

// ─── Secondary Button ──────────────────────────────────────────────
export const SecondaryButton = ({ label, onPress, style }) => (
  <TouchableOpacity
    style={[styles.secondaryBtn, style]}
    onPress={onPress}
    activeOpacity={0.85}
  >
    <Text style={styles.secondaryBtnText}>{label}</Text>
  </TouchableOpacity>
);

// ─── Labelled Input ────────────────────────────────────────────────
export const InputField = ({
  label,
  placeholder,
  value,
  onChangeText,
  secureTextEntry,
  keyboardType,
  autoCapitalize,
  icon,
}) => (
  <View style={styles.inputWrapper}>
    <Text style={styles.inputLabel}>{label}</Text>
    <View style={styles.inputContainer}>
      {icon && <Text style={styles.inputIcon}>{icon}</Text>}
      <TextInput
        style={styles.input}
        placeholder={placeholder}
        placeholderTextColor={Colors.textDim}
        value={value}
        onChangeText={onChangeText}
        secureTextEntry={secureTextEntry}
        keyboardType={keyboardType || 'default'}
        autoCapitalize={autoCapitalize || 'none'}
        selectionColor={Colors.green}
      />
    </View>
  </View>
);

// ─── Section Header ────────────────────────────────────────────────
export const SectionHeader = ({ title, action, onAction }) => (
  <View style={styles.sectionHeader}>
    <Text style={styles.sectionTitle}>{title}</Text>
    {action && (
      <TouchableOpacity onPress={onAction}>
        <Text style={styles.sectionAction}>{action}</Text>
      </TouchableOpacity>
    )}
  </View>
);

// ─── Badge ─────────────────────────────────────────────────────────
export const Badge = ({ label, type = 'default' }) => {
  const bg = {
    fresh: Colors.bgGreen,
    info: Colors.blueDark,
    auction: Colors.purpleDark,
    default: Colors.bgCardAlt,
  }[type];
  const color = {
    fresh: Colors.green,
    info: Colors.blue,
    auction: Colors.purple,
    default: Colors.textMuted,
  }[type];
  const border = {
    fresh: Colors.greenBorder,
    info: Colors.blueBorder,
    auction: Colors.purpleBorder,
    default: Colors.border,
  }[type];

  return (
    <View style={[styles.badge, { backgroundColor: bg, borderColor: border }]}>
      <Text style={[styles.badgeText, { color }]}>{label}</Text>
    </View>
  );
};

// ─── Stat Card ─────────────────────────────────────────────────────
export const StatCard = ({ label, value, sub, accent }) => (
  <View style={styles.statCard}>
    <Text style={styles.statLabel}>{label}</Text>
    <Text style={[styles.statValue, accent && { color: accent }]}>{value}</Text>
    {sub && <Text style={styles.statSub}>{sub}</Text>}
  </View>
);

// ─── Divider ───────────────────────────────────────────────────────
export const Divider = () => <View style={styles.divider} />;

const styles = StyleSheet.create({
  primaryBtn: {
    backgroundColor: Colors.green,
    borderRadius: Radius.md,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    color: Colors.bgPrimary,
    fontFamily: FontFamily.headingMedium,
    fontSize: 15,
    letterSpacing: 0.5,
  },
  secondaryBtn: {
    backgroundColor: 'transparent',
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    color: Colors.textSecondary,
    fontFamily: FontFamily.bodyMedium,
    fontSize: 14,
  },
  inputWrapper: {
    marginBottom: Spacing.lg,
  },
  inputLabel: {
    color: Colors.textMuted,
    fontFamily: FontFamily.bodyMedium,
    fontSize: 12,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    marginBottom: 6,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.bgSecondary,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: Spacing.md,
  },
  inputIcon: {
    fontSize: 16,
    marginRight: 8,
  },
  input: {
    flex: 1,
    color: Colors.textPrimary,
    fontFamily: FontFamily.body,
    fontSize: 15,
    paddingVertical: 13,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  sectionTitle: {
    color: Colors.textMuted,
    fontFamily: FontFamily.headingMedium,
    fontSize: 11,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
  },
  sectionAction: {
    color: Colors.blueMid,
    fontFamily: FontFamily.body,
    fontSize: 12,
  },
  badge: {
    borderRadius: Radius.sm,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  badgeText: {
    fontSize: 10,
    fontFamily: FontFamily.headingMedium,
    letterSpacing: 0.3,
  },
  statCard: {
    backgroundColor: Colors.bgCard,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
    flex: 1,
  },
  statLabel: {
    color: Colors.textDim,
    fontSize: 10,
    fontFamily: FontFamily.bodyMedium,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  statValue: {
    color: Colors.textPrimary,
    fontSize: 18,
    fontFamily: FontFamily.heading,
  },
  statSub: {
    color: Colors.greenMid,
    fontSize: 10,
    fontFamily: FontFamily.body,
    marginTop: 2,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.bgSecondary,
    marginVertical: Spacing.sm,
  },
});
