// (the download notification's native service, downloadNotification.js)
let running = false;
const BackgroundService = {
  start: jest.fn(async (task) => { running = true; task().catch(() => {}); }),
  stop: jest.fn(async () => { running = false; }),
  isRunning: jest.fn(() => running),
  updateNotification: jest.fn(async () => {}),
  on: jest.fn(),
  _reset: () => { running = false; },
};
export default BackgroundService;
