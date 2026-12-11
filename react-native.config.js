module.exports = {
  dependencies: {
    // Android only: the download notification (downloadNotification.js). Not linked on iOS, which has
    // no such service (its downloads pause off screen and go on when the app is back).
    'react-native-background-actions': {platforms: {ios: null}},
  }
}
