'use strict';

/**
 * Is this an Android device with little memory (a 32-bit app, or one Android says is low on it)? As
 * SoferDeviceProfileModule.kt says; an Android device whose profile cannot be read counts as one.
 */
import { NativeModules, Platform } from 'react-native';

export const isLowMemoryAndroid = Platform.OS === 'android'
  && NativeModules.SoferDeviceProfile?.isLowMemoryAndroid !== false;
