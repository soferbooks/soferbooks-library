/**
 * The security review of 2026-12-06: a link's host is compared whole, only web pages open in a browser,
 * and a zip that would unpack to far more than its size (or the phone's free space) is refused.
 */
jest.mock('react-native-zip-archive', () => ({unzip: jest.fn(() => Promise.resolve()), getUncompressedSize: jest.fn()}));
import * as FileSystem from 'expo-file-system/legacy';
import {unzip, getUncompressedSize} from 'react-native-zip-archive';
import Sefaria from '../sefaria';
import DeepLinkRouter from '../DeepLinkRouter';
import {isWebUrl} from '../ReaderApp';
import {safeUnzip, MAX_UNZIP_RATIO, UnzipError, LowSpaceError} from '../storage';

const makeProps = () => ({
  openNav: jest.fn(), openMenu: jest.fn(), openRef: jest.fn(), openUri: jest.fn(), openTextTocDirectly: jest.fn(),
  openSearch: jest.fn(), setSearchOptions: jest.fn(), setTextLanguage: jest.fn(), setNavigationCategories: jest.fn(),
});

describe('deep links: the whole host', () => {
  test.each(['https://evil-sefaria.org.x/Genesis.1', 'https://sefaria.org.evil.com/Genesis.1', 'https://notsefaria.org/Genesis.1'])(
    '%s goes to the browser, never opened as a passage', url => {
      const nameSpy = jest.spyOn(Sefaria.api, 'name').mockResolvedValue({completion_objects: []});
      const props = makeProps();
      new DeepLinkRouter(props).route(url, true);
      expect(props.openUri).toHaveBeenCalledWith(url);
      expect(props.openRef).not.toHaveBeenCalled();
      nameSpy.mockRestore();
    });
});

describe('only web pages open', () => {
  test.each(['https://soferbooks.com', 'http://example.org/a?b', ' HTTPS://x.y '])('%s opens', u => expect(isWebUrl(u)).toBe(true));
  test.each(['intent://x#Intent;end', 'file:///data/x', 'javascript:alert(1)', 'tel:123', 'market://details?id=x', '', null])(
    '%s does not', u => expect(isWebUrl(u)).toBe(false));
});

describe('the size a zip unpacks to', () => {
  beforeEach(() => {
    unzip.mockClear();
    jest.spyOn(FileSystem, 'getInfoAsync').mockResolvedValue({exists: true, size: 1e6});
  });
  afterEach(() => jest.restoreAllMocks());

  test('a book unpacking to a few times its size is unzipped', async () => {
    getUncompressedSize.mockResolvedValue(6e6);
    await safeUnzip('file:///w/a.zip', 'file:///w/a/');
    expect(unzip).toHaveBeenCalled();
  });
  test('a zip unpacking to more than MAX_UNZIP_RATIO times its size is refused, nothing written', async () => {
    getUncompressedSize.mockResolvedValue(1e6 * MAX_UNZIP_RATIO + 1);
    await expect(safeUnzip('file:///w/a.zip', 'file:///w/a/')).rejects.toBeInstanceOf(UnzipError);
    expect(unzip).not.toHaveBeenCalled();
  });
  test('more than the phone has free is refused', async () => {
    getUncompressedSize.mockResolvedValue(30e6);
    jest.spyOn(FileSystem, 'getFreeDiskStorageAsync').mockResolvedValue(10e6);
    await expect(safeUnzip('file:///w/a.zip', 'file:///w/a/')).rejects.toBeInstanceOf(LowSpaceError);
    expect(unzip).not.toHaveBeenCalled();
  });
  test('when the size cannot be read the unzip goes on', async () => {
    getUncompressedSize.mockRejectedValue(new Error('no'));
    await safeUnzip('file:///w/a.zip', 'file:///w/a/');
    expect(unzip).toHaveBeenCalled();
  });
});
