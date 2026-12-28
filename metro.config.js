const { getDefaultConfig } = require('expo/metro-config');
const { mergeConfig } = require('@react-native/metro-config');
const path = require('path');

// SoferBooks ships without Firebase: route the remaining Crashlytics imports to a local
// no-op shim (see shims/crashlytics.js).
const MODULE_ALIASES = {
  '@react-native-firebase/crashlytics': path.resolve(__dirname, 'shims/crashlytics.js'),
};

const defaultConfig = getDefaultConfig(__dirname);
const { assetExts, sourceExts } = defaultConfig.resolver;

/**
 * Metro configuration
 * * https://reactnative.dev/docs/metro
 *
 * @type {import('@react-native/metro-config').MetroConfig}
 */


const config = {
  // (a helper for every core - 8 to 16 of them - ran the shared PC out of memory in the middle of a build, 2026-12-28)
  maxWorkers: Number(process.env.METRO_WORKERS) || 3,
  transformer: {
    babelTransformerPath: require.resolve("react-native-svg-transformer")
  },
  resolver: {
    assetExts: assetExts.filter((ext) => ext !== "svg"),
    sourceExts: [...sourceExts, "svg"],
    resolveRequest: (context, moduleName, platform) => {
      if (MODULE_ALIASES[moduleName]) {
        return { type: 'sourceFile', filePath: MODULE_ALIASES[moduleName] };
      }
      return context.resolveRequest(context, moduleName, platform);
    },
  }
};

module.exports = mergeConfig(defaultConfig, config);
