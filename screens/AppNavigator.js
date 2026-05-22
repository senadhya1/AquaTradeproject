import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import LoginScreen from './LoginScreen';
import RegisterScreen from './RegisterScreen';
import BuyerScreen from './BuyerScreen';
import FishermanHomeScreen from './FishermanHomeScreen';
import AIForecastScreen from './AIForecastScreen';
import ChatScreen from './ChatScreen';

const Stack = createNativeStackNavigator();

const AppNavigator = () => {
  return (
    <NavigationContainer>
      <Stack.Navigator
        initialRouteName="Login"
        screenOptions={{
          headerShown: false,
        }}
      >
        <Stack.Screen name="Login" component={LoginScreen} />
        <Stack.Screen name="Register" component={RegisterScreen} />
        <Stack.Screen name="FishermanHome" component={FishermanHomeScreen} />
        <Stack.Screen name="Chat" component={ChatScreen} />
        <Stack.Screen name="AIForecast" component={AIForecastScreen} />
        <Stack.Screen name="BuyerHome" component={BuyerScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
};

export default AppNavigator;