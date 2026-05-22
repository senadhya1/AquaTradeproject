import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontFamily, Radius } from '../theme/colors';

import BuyerScreen from '../screens/BuyerScreen';
import MarketplaceScreen from '../screens/MarketplaceScreen';
import ProfileScreen from '../screens/ProfileScreen';
import CommunityScreen from '../screens/CommunityScreen';
import ProductDetailScreen from '../screens/ProductDetailScreen';
import ChatScreen from '../screens/ChatScreen';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

const TAB_ICONS = {
  Home: { icon: 'home', filled: 'home' },
  Marketplace: { icon: 'cart-outline', filled: 'cart' },
  Community: { icon: 'people-outline', filled: 'people' },
  Profile: { icon: 'person-outline', filled: 'person' },
};

function CustomTabBar({ state, descriptors, navigation }) {
  return (
    <View style={styles.tabBar}>
      {state.routes.map((route, index) => {
        const isFocused = state.index === index;
        const onPress = () => {
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!isFocused && !event.defaultPrevented) {
            navigation.navigate(route.name);
          }
        };
        const iconName = isFocused ? TAB_ICONS[route.name].filled : TAB_ICONS[route.name].icon;
        const iconColor = isFocused ? Colors.blueMid : Colors.textDim;
        
        return (
          <TouchableOpacity
            key={route.key}
            style={styles.tabItem}
            onPress={onPress}
            activeOpacity={0.7}
          >
            <Ionicons name={iconName} size={24} color={iconColor} />
            <Text style={[styles.tabLabel, isFocused && styles.tabLabelActive]}>
              {route.name}
            </Text>
            {isFocused && <View style={styles.tabIndicator} />}
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

function HomeWrapper({ route, navigation }) {
  return <BuyerScreen route={route} navigation={navigation} />;
}

function ProfileWrapper({ route, navigation }) {
  return <ProfileScreen route={route} navigation={navigation} />;
}

function MarketplaceStackNavigator({ route }) {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="MarketplaceList" component={MarketplaceScreen} initialParams={route?.params} />
      <Stack.Screen name="ProductDetail" component={ProductDetailScreen} />
      <Stack.Screen name="Chat" component={ChatScreen} />
    </Stack.Navigator>
  );
}

function CommunityStackNavigator({ route }) {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="CommunityMain" component={CommunityScreen} initialParams={route?.params} />
      <Stack.Screen name="Chat" component={ChatScreen} />
    </Stack.Navigator>
  );
}

export default function BottomTabNavigator({ route }) {
  return (
    <Tab.Navigator
      tabBar={(props) => <CustomTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tab.Screen name="Home" component={HomeWrapper} initialParams={route?.params} />
      <Tab.Screen name="Marketplace" component={MarketplaceStackNavigator} initialParams={route?.params} />
      <Tab.Screen name="Community" component={CommunityStackNavigator} initialParams={route?.params} />
      <Tab.Screen name="Profile" component={ProfileWrapper} initialParams={route?.params} />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    flexDirection: 'row',
    backgroundColor: Colors.bgPrimary,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    paddingBottom: 20,
    paddingTop: 10,
    paddingHorizontal: 8,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
  },
  tabLabel: {
    color: Colors.textDim,
    fontFamily: FontFamily.body,
    fontSize: 10,
  },
  tabLabelActive: {
    color: Colors.blueMid,
    fontFamily: FontFamily.bodyMedium,
  },
  tabIndicator: {
    width: 6,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: Colors.blueMid,
    marginTop: 2,
  },
});
