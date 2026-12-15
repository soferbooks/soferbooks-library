// The phone's notifications (tracker/reminders.js), kept in a list for the tests to read
const kept = new Map();
const api = {
  getTriggerNotificationIds: jest.fn(async () => [...kept.keys()]),
  cancelTriggerNotifications: jest.fn(async ids => { ids.forEach(id => kept.delete(id)); }),
  createTriggerNotification: jest.fn(async (n, trigger) => { kept.set(n.id, { ...n, trigger }); return n.id; }),
  cancelDisplayedNotification: jest.fn(async () => {}),
  createChannel: jest.fn(async c => c.id),
  setNotificationCategories: jest.fn(async () => {}),
  getNotificationSettings: jest.fn(async () => ({ authorizationStatus: -1 })),
  requestPermission: jest.fn(async () => ({ authorizationStatus: 1 })),
  openNotificationSettings: jest.fn(async () => {}),
  getInitialNotification: jest.fn(async () => null),
  onForegroundEvent: jest.fn(() => () => {}),
  onBackgroundEvent: jest.fn(),
};
module.exports = {
  __esModule: true, default: api, _kept: kept,
  EventType: { DISMISSED: 0, PRESS: 1, ACTION_PRESS: 2, DELIVERED: 3 },
  AuthorizationStatus: { NOT_DETERMINED: -1, DENIED: 0, AUTHORIZED: 1, PROVISIONAL: 2 },
  AndroidImportance: { DEFAULT: 3 }, AndroidStyle: { BIGTEXT: 1 }, TriggerType: { TIMESTAMP: 0 },
  AlarmType: { SET: 0, SET_AND_ALLOW_WHILE_IDLE: 1 },
};
