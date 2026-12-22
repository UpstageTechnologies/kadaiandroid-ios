const mockStorage = new Map();

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async key => (mockStorage.has(key) ? mockStorage.get(key) : null)),
  setItem: jest.fn(async (key, value) => {
    mockStorage.set(key, String(value));
  }),
  removeItem: jest.fn(async key => {
    mockStorage.delete(key);
  }),
}));

const mockBatchOps = [];
const mockFirestoreDocs = new Map();

jest.mock('@react-native-firebase/firestore', () => ({
  getFirestore: jest.fn(() => ({})),
  collection: jest.fn((_db, ...segments) => ({ path: segments.join('/') })),
  doc: jest.fn((_db, ...segments) => ({ path: segments.join('/'), id: segments[segments.length - 1] })),
  getDocs: jest.fn(async ref => {
    const prefix = `${ref.path}/`;
    const docs = [];
    for (const [k, v] of mockFirestoreDocs.entries()) {
      if (k.startsWith(prefix)) {
        const id = k.slice(prefix.length);
        if (!id.includes('/')) {
          docs.push({ id, ref: { path: k }, data: () => v });
        }
      }
    }
    return { empty: docs.length === 0, docs };
  }),
  getDoc: jest.fn(async ref => {
    const val = mockFirestoreDocs.get(ref.path);
    return { exists: () => val !== undefined, data: () => val };
  }),
  deleteDoc: jest.fn(async ref => {
    mockFirestoreDocs.delete(ref.path);
  }),
  updateDoc: jest.fn(async (ref, data) => {
    const prev = mockFirestoreDocs.get(ref.path) || {};
    mockFirestoreDocs.set(ref.path, { ...prev, ...data });
  }),
  writeBatch: jest.fn(() => ({
    set: (ref, data, opts) => {
      mockBatchOps.push({ ref, data, opts });
    },
    commit: async () => {
      while (mockBatchOps.length > 0) {
        const op = mockBatchOps.shift();
        const prev = op.opts?.merge ? mockFirestoreDocs.get(op.ref.path) || {} : {};
        mockFirestoreDocs.set(op.ref.path, { ...prev, ...op.data });
      }
    },
  })),
}));

jest.mock('react-native-geolocation-service', () => ({
  getCurrentPosition: jest.fn(),
  requestAuthorization: jest.fn(async () => 'granted'),
}));

import {
  DEFAULT_USER_LOCATION,
  buildAddressDedupeKey,
  deleteSavedAddress,
  fetchUserSavedAddresses,
  getCachedLocation,
  isAddressComplete,
  isShopWithinRadius,
  isValidConfirmedLocation,
  migrateGuestAddressesToUser,
  normalizeAddressPayload,
  normalizeAddressTag,
  saveActiveLocation,
  saveInitialUserLocation,
  saveSavedDeliveryAddress,
  setDefaultSavedAddress,
} from '../src/services/locationService';

describe('Location Service & Discovery Validation', () => {
  beforeEach(() => {
    mockStorage.clear();
    mockFirestoreDocs.clear();
    mockBatchOps.length = 0;
  });

  test('rejects default/unconfirmed fallback locations from counting as confirmed', async () => {
    expect(isValidConfirmedLocation(null)).toBe(false);
    expect(isValidConfirmedLocation(DEFAULT_USER_LOCATION)).toBe(false);
    expect(
      isValidConfirmedLocation({
        id: 'custom_1',
        lat: 9.3519,
        lon: 77.9163,
        city: 'Sattur',
        isConfirmed: false,
      })
    ).toBe(false);
    expect(
      isValidConfirmedLocation({
        id: 'custom_2',
        lat: 0,
        lon: 0,
        city: 'Sattur',
      })
    ).toBe(false);

    await mockStorage.set('@kadai_active_address', JSON.stringify(DEFAULT_USER_LOCATION));
    expect(await getCachedLocation()).toBeNull();
  });

  test('validates complete structured address without fake precision fallbacks', () => {
    const partial = normalizeAddressPayload({
      lat: 9.9252,
      lon: 78.1198,
      city: 'Madurai',
      street: 'Anna Nagar',
    });
    expect(partial.city).toBe('Madurai');
    expect(partial.pincode).toBe('');
    expect(partial.receiverPhone).toBe('');
    expect(isValidConfirmedLocation(partial)).toBe(true);
    expect(isAddressComplete(partial)).toBe(false);

    const complete = normalizeAddressPayload({
      doorNumber: '42B',
      completeAddress: '42B, Lakshmi Nivas',
      street: '80 Feet Road',
      area: 'Anna Nagar',
      subLocality: 'Vandiyur',
      city: 'Madurai',
      district: 'Madurai',
      state: 'Tamil Nadu',
      pincode: '625020',
      country: 'India',
      lat: 9.9252,
      lon: 78.1198,
      tag: 'Office',
    });
    expect(isAddressComplete(complete)).toBe(true);
    expect(complete.tag).toBe('Office');
  });

  test('normalizes Home, Office, and Other tags with custom label', () => {
    expect(normalizeAddressTag('Home')).toBe('Home');
    expect(normalizeAddressTag('Work')).toBe('Office');
    expect(normalizeAddressTag('Others')).toBe('Other');
    expect(normalizeAddressTag('Parents Home')).toBe('Parents Home');
  });

  test('enforces strict 3 km local proximity when coordinates exist and city fallback otherwise', () => {
    const customer = { lat: 9.9252, lon: 78.1198, city: 'Madurai', area: 'Anna Nagar' };

    // ~1.4 km away -> eligible within 3 km
    const nearbyShop = { address: { lat: 9.935, lon: 78.128, city: 'Madurai' } };
    const nearCheck = isShopWithinRadius(customer, nearbyShop, 3);
    expect(nearCheck.eligible).toBe(true);
    expect(nearCheck.distanceKm).toBeLessThanOrEqual(3);

    // ~18 km away -> excluded even though same district/city string
    const farShop = { address: { lat: 10.05, lon: 78.22, city: 'Madurai' } };
    const farCheck = isShopWithinRadius(customer, farShop, 3);
    expect(farCheck.eligible).toBe(false);
    expect(farCheck.distanceKm).toBeGreaterThan(3);

    // Shop without coords -> uses city fallback
    const noCoordsSameCity = { address: { city: 'Madurai' } };
    expect(isShopWithinRadius(customer, noCoordsSameCity, 3).eligible).toBe(true);
  });

  test('saves guest addresses locally, toggles default, deletes cleanly, and migrates without duplicates', async () => {
    const addr1 = await saveActiveLocation(null, {
      id: 'addr_home',
      tag: 'Home',
      completeAddress: '12 Main St',
      street: 'Main St',
      city: 'Sattur',
      state: 'Tamil Nadu',
      pincode: '626203',
      lat: 9.3519,
      lon: 77.9163,
      isDefault: true,
    });
    const addr2 = await saveActiveLocation(null, {
      id: 'addr_other',
      tag: 'Other',
      customLabel: 'Parents',
      completeAddress: '88 Temple Rd',
      street: 'Temple Rd',
      city: 'Madurai',
      state: 'Tamil Nadu',
      pincode: '625001',
      lat: 9.9195,
      lon: 78.1193,
      isDefault: false,
    });

    expect(addr1.isConfirmed).toBe(true);
    expect(addr2.customLabel).toBe('Parents');

    let guestSaved = await fetchUserSavedAddresses(null);
    expect(guestSaved).toHaveLength(2);
    expect(guestSaved[0].id).toBe('addr_home');

    // Switch default to addr_other
    await setDefaultSavedAddress(null, 'addr_other');
    guestSaved = await fetchUserSavedAddresses(null);
    expect(guestSaved[0].id).toBe('addr_other');
    expect(guestSaved[0].isDefault).toBe(true);

    // Migrate to user uid_123 twice and verify zero duplicates in Firestore
    const firstMig = await migrateGuestAddressesToUser('uid_123');
    expect(firstMig.migratedCount).toBe(2);
    const secondMig = await migrateGuestAddressesToUser('uid_123');
    expect(secondMig.migratedCount).toBe(0);

    // Dedupe key consistency
    expect(buildAddressDedupeKey(addr1)).toBe(buildAddressDedupeKey({ ...addr1, id: 'different' }));

    // Delete active address -> falls back to next remaining valid address instead of DEFAULT_USER_LOCATION
    await deleteSavedAddress(null, 'addr_other', addr2);
    const activeAfterDelete = await getCachedLocation();
    expect(activeAfterDelete.id).toBe('addr_home');
  });

  test('saveSavedDeliveryAddress preserves initialLocation when adding another address', async () => {
    await saveInitialUserLocation('uid_init', {
      tag: 'Home',
      street: '10 Anna Salai',
      area: 'Teynampet',
      city: 'Chennai',
      district: 'Chennai',
      state: 'Tamil Nadu',
      pincode: '600018',
      country: 'India',
      lat: 13.0418,
      lon: 80.2512,
      locationSource: 'gps',
    });

    await saveSavedDeliveryAddress(
      'uid_init',
      {
        id: 'addr_office_1',
        tag: 'Office',
        completeAddress: '45 IT Expressway',
        street: 'OMR',
        area: 'Thoraipakkam',
        city: 'Chennai',
        state: 'Tamil Nadu',
        pincode: '600097',
        lat: 12.9389,
        lon: 80.2337,
        receiverName: 'Ravi',
        receiverPhone: '9876543210',
      },
      { makeDefault: false, activateSession: true },
    );

    const customerDoc = mockFirestoreDocs.get('customers/uid_init');
    expect(customerDoc.initialLocation.city).toBe('Chennai');
    expect(customerDoc.initialLocation.pincode).toBe('600018');
    expect(customerDoc.address.pincode).toBe('600018');
    expect(mockFirestoreDocs.get('customers/uid_init/saved_addresses/addr_office_1').pincode).toBe('600097');
  });
});
