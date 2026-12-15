'use strict';

import {
  AppRegistry,
  LogBox,
  Platform,
} from 'react-native';
import React, { useReducer } from 'react';
import { gestureHandlerRootHOC } from 'react-native-gesture-handler';
import {
  GlobalStateContext,
  DispatchContext,
  reducer,
  DEFAULT_STATE,
  getTheme,
} from './StateManager';
import {ErrorBoundaryFallbackComponent} from "./ErrorBoundaryFallbackComponent";
import { generalAppErrorAlert } from './errors';
import {ErrorBoundary, useErrorBoundary} from "react-error-boundary";
import { SafeAreaProvider } from 'react-native-safe-area-context';
import ReaderApp from './ReaderApp';
import { initPlatformInfo } from './isMac';

if (process.env.NODE_ENV !== "production" && false) {
  const whyDidYouRender = require("@welldone-software/why-did-you-render");
  whyDidYouRender(React, {
    collapseGroups: true,
  });
}

LogBox.ignoreLogs([
  'Failed prop type: Invalid prop `TextComponent` of type `object` supplied to `HtmlView`',
  'Failed prop type: Invalid prop `RootComponent` of type `object` supplied to `HtmlView`',
  'You seem to update props of the "TRenderEngineProvider" component in short periods of time, causing costly tree rerenders',  // seems to not be a real issue
  'You seem to update the renderersProps prop(s) of the "RenderHTML" component in short periods of time',  // seems to not be a real issue
  'You seem to update the renderers prop(s) of the "RenderHTML" component',  // slightly different wording
]);

const ReaderAppGesturified = gestureHandlerRootHOC(ReaderApp);

const FunctionalReaderAppWrapper = () => {
  /**
   * Functional component wrapper of ReaderApp that allows use of hooks that can then be passed in as props
   */
  const [ globalState, dispatch ] = useReducer(reducer, DEFAULT_STATE);
  const theme = getTheme(globalState.themeStr);
  const { showBoundary } = useErrorBoundary();
  return (
      <DispatchContext.Provider value={dispatch}>
        <GlobalStateContext.Provider value={globalState}>
          <ReaderAppGesturified
              { ...globalState }
              theme={theme}
              dispatch={dispatch}
              showErrorBoundary={showBoundary}
          />
        </GlobalStateContext.Provider>
      </DispatchContext.Provider>
  );
};

const Root = (initialProps) => {
  initPlatformInfo(initialProps);
  return (
      <ErrorBoundary FallbackComponent={ErrorBoundaryFallbackComponent} onError={generalAppErrorAlert}>
        <SafeAreaProvider>
          <FunctionalReaderAppWrapper />
        </SafeAreaProvider>
      </ErrorBoundary>
  );
}
Root.whyDidYouRender = true;
AppRegistry.registerComponent('ReaderApp', () => Root);

// A learning reminder's "Mark as done", pressed with the app closed (tracker/reminders.js)
require('./tracker/reminders').registerBackground();

// Android's home-screen widget of the pinned tabs, drawn also with the app closed (widgets/)
if (Platform.OS === 'android') {
  const { registerWidgetTaskHandler, registerWidgetConfigurationScreen } = require('react-native-android-widget');
  registerWidgetTaskHandler(require('./widgets/AndroidTabsWidget').pinnedTabsWidgetTaskHandler);
  // (the one-tab widget's choice of tab, when it is added)
  registerWidgetConfigurationScreen(require('./widgets/OneTabChooser').default);
}
