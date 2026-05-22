import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import LoginScreen from './screens/LoginScreen';
import RegisterScreen from './screens/RegisterScreen';
import BuyerHomeTabs from './screens/TabNavigator';
import FishermanHomeScreen from './screens/FishermanHomeScreen';
import AIForecastScreen from './screens/AIForecastScreen';

const Stack = createNativeStackNavigator();

export default function App() {
  return (
    <SafeAreaProvider>
      <NavigationContainer>
        <Stack.Navigator
          initialRouteName="Login"
          screenOptions={{
            headerShown: false,
            animation: 'slide_from_right',
          }}
        >
          <Stack.Screen
            name="Login"
            component={LoginScreen}
            options={{ animation: 'fade' }}
          />

          <Stack.Screen
            name="Register"
            component={RegisterScreen}
            options={{ animation: 'slide_from_bottom' }}
          />

          <Stack.Screen
            name="FishermanHome"
            component={FishermanHomeScreen}
            options={{ headerShown: false }}
          />

          <Stack.Screen
            name="BuyerHome"
            component={BuyerHomeTabs}
            options={{ headerShown: false }}
          />

          <Stack.Screen
            name="AIForecast"
            component={AIForecastScreen}
            options={{ headerShown: false }}
          />

        </Stack.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}