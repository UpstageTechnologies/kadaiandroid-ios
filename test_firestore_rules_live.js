// test_firestore_rules_live.js
// Executable Firestore Security Rules Test Suite
// Running against live Firebase Firestore Emulator

const HOST = 'http://127.0.0.1:8088';
const PROJECT_ID = 'kadaiapp-test';
const BASE_URL = `${HOST}/v1/projects/${PROJECT_ID}/databases/(default)/documents`;

function createMockJwt(uid) {
  const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({
    user_id: uid,
    sub: uid,
    aud: PROJECT_ID,
    iss: `https://securetoken.google.com/${PROJECT_ID}`,
    auth_time: Math.floor(Date.now() / 1000)
  })).toString('base64url');
  return `${header}.${payload}.`;
}

// Helper: Make HTTP request to emulator
async function request(path, options = {}) {
  const url = path.startsWith('http') ? path : `${BASE_URL}/${path}`;
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {})
  };

  // Auth token simulation
  if (options.auth) {
    if (options.auth === 'admin') {
      headers['Authorization'] = 'Bearer owner';
    } else {
      headers['Authorization'] = `Bearer ${createMockJwt(options.auth)}`;
    }
  }

  const res = await fetch(url, {
    method: options.method || 'GET',
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined
  });

  let data = null;
  try {
    data = await res.json();
  } catch (e) {}

  return {
    status: res.status,
    ok: res.ok,
    data
  };
}

// Convert plain JS object to Firestore REST fields format
function toFirestoreFields(obj) {
  const fields = {};
  for (const [key, val] of Object.entries(obj)) {
    if (val === null || val === undefined) {
      fields[key] = { nullValue: null };
    } else if (typeof val === 'string') {
      fields[key] = { stringValue: val };
    } else if (typeof val === 'number') {
      if (Number.isInteger(val)) {
        fields[key] = { integerValue: String(val) };
      } else {
        fields[key] = { doubleValue: val };
      }
    } else if (typeof val === 'boolean') {
      fields[key] = { booleanValue: val };
    } else if (Array.isArray(val)) {
      fields[key] = {
        arrayValue: {
          values: val.map(v => {
            if (typeof v === 'object') return { mapValue: { fields: toFirestoreFields(v) } };
            if (typeof v === 'string') return { stringValue: v };
            if (typeof v === 'number') return { integerValue: String(v) };
            if (typeof v === 'boolean') return { booleanValue: v };
            return { nullValue: null };
          })
        }
      };
    } else if (typeof val === 'object') {
      fields[key] = { mapValue: { fields: toFirestoreFields(val) } };
    }
  }
  return fields;
}

// Helper for admin seeding
async function adminSeed(docPath, data) {
  const res = await request(docPath, {
    method: 'PATCH',
    auth: 'admin',
    body: { fields: toFirestoreFields(data) }
  });
  if (!res.ok) {
    throw new Error(`Admin seed failed for ${docPath}: ${res.status} ${JSON.stringify(res.data)}`);
  }
}

async function runTestSuite() {
  console.log('===============================================================');
  console.log('   UPSTAGE KADAI - LIVE FIRESTORE SECURITY RULES TEST SUITE    ');
  console.log('===============================================================');

  // Step 1: Seed base test data
  console.log('\n[SETUP] Seeding initial test data via Admin SDK...');
  
  // 1. Categories, Products, Banners
  await adminSeed('categories/cat_grocery', { name: 'Grocery & Staples', active: true });
  await adminSeed('categories/cat_grocery/subcategories/sub_rice', { name: 'Rice & Grains' });
  await adminSeed('products/prod_rice_5kg', { name: 'Ponni Rice 5kg', price: 320 });
  await adminSeed('banners/banner_diwali', { title: 'Diwali Offer', imageUrl: 'https://example.com/banner.jpg' });

  // 2. Verified Seller 1 (Restaurant)
  await adminSeed('users/seller_restaurant', {
    role: 'seller',
    shopName: 'Annapoorna Restaurant',
    shopType: 'Restaurant',
    businessType: 'Restaurant',
    city: 'Chennai',
    active: true
  });
  await adminSeed('users/seller_restaurant/restaurant_menu/dish_biryani', {
    name: 'Special Biryani',
    price: 220,
    category: 'Main Course',
    isAvailable: true
  });
  await adminSeed('users/seller_restaurant/inventory/item_water', {
    name: 'Mineral Water 1L',
    price: 20,
    quantity: 50
  });
  await adminSeed('users/seller_restaurant/global_inventory/item_masala', {
    name: 'Biryani Masala 100g',
    price: 65,
    quantity: 100
  });

  // 3. Regular Seller 2 (Grocery Store)
  await adminSeed('users/seller_store', {
    role: 'seller',
    shopName: 'Murugan Supermarket',
    shopType: 'Store',
    city: 'Chennai',
    active: true
  });

  // 4. Non-Seller User (Internal admin or regular user in users collection)
  await adminSeed('users/user_internal', {
    role: 'admin',
    name: 'Staff Member',
    email: 'admin@kadai.internal'
  });

  // 5. Customer A Profile and Cart
  await adminSeed('customers/custA', {
    uid: 'custA',
    name: 'Customer Alice',
    mobile: '+919876543210'
  });
  await adminSeed('customers/custA/cart/mainCart', {
    items: [{ id: 'dish_biryani', name: 'Special Biryani', price: 220, qty: 1 }],
    total: 220
  });
  await adminSeed('customers/custA/saved_addresses/addrA1', {
    addressLine: '12, Anna Salai, Chennai',
    pincode: '600002'
  });
  await adminSeed('customers/custA/orders/ordA_history', {
    orderId: 'ordA_history',
    totalAmount: 220,
    status: 'Delivered'
  });

  // 6. Customer B Profile
  await adminSeed('customers/custB', {
    uid: 'custB',
    name: 'Customer Bob',
    mobile: '+919876543211'
  });

  console.log('[SETUP] Seed completed successfully.\n');

  let passed = 0;
  let failed = 0;

  async function test(name, expectedStatus, requestPromise) {
    try {
      const res = await requestPromise();
      const isExpected = (typeof expectedStatus === 'number')
        ? res.status === expectedStatus
        : expectedStatus.includes(res.status);

      if (isExpected) {
        console.log(`[PASS] ${name} (Status: ${res.status})`);
        passed++;
      } else {
        console.error(`[FAIL] ${name} - Expected: ${expectedStatus}, Got: ${res.status}`);
        console.error('       Response:', JSON.stringify(res.data));
        failed++;
      }
    } catch (err) {
      console.error(`[FAIL] ${name} - Error: ${err.message}`);
      failed++;
    }
  }

  console.log('--- TEST GROUP 1: PUBLIC GUEST BROWSING ---');
  await test('1. Guest reads categories', 200, () => request('categories/cat_grocery'));
  await test('2. Guest reads category subcategories', 200, () => request('categories/cat_grocery/subcategories/sub_rice'));
  await test('3. Guest reads products catalog', 200, () => request('products/prod_rice_5kg'));
  await test('4. Guest reads banners', 200, () => request('banners/banner_diwali'));
  await test('5. Guest reads verified seller profile', 200, () => request('users/seller_restaurant'));
  await test('6. Guest reads seller restaurant menu', 200, () => request('users/seller_restaurant/restaurant_menu/dish_biryani'));
  await test('7. Guest reads seller local inventory', 200, () => request('users/seller_restaurant/inventory/item_water'));
  await test('8. Guest reads seller global inventory', 200, () => request('users/seller_restaurant/global_inventory/item_masala'));
  await test('9. Guest attempts to read non-seller user profile', 403, () => request('users/user_internal'));
  await test('10. Guest attempts to write to categories', 403, () => request('categories/hacked_cat', {
    method: 'PATCH',
    body: { fields: toFirestoreFields({ name: 'Hacked' }) }
  }));
  await test('11. Guest attempts to write to seller inventory', 403, () => request('users/seller_restaurant/inventory/hacked_item', {
    method: 'PATCH',
    body: { fields: toFirestoreFields({ name: 'Hacked', price: 1 }) }
  }));

  console.log('\n--- TEST GROUP 2: CUSTOMER PRIVATE DATA & ISOLATION ---');
  await test('12. Guest attempts to read customer profile', 403, () => request('customers/custA'));
  await test('13. Guest attempts to read customer cart', 403, () => request('customers/custA/cart/mainCart'));
  await test('14. Guest attempts to read customer saved addresses', 403, () => request('customers/custA/saved_addresses/addrA1'));
  await test('15. Guest attempts to read customer order history', 403, () => request('customers/custA/orders/ordA_history'));
  await test('16. Customer A reads own profile', 200, () => request('customers/custA', { auth: 'custA' }));
  await test('17. Customer A reads own cart', 200, () => request('customers/custA/cart/mainCart', { auth: 'custA' }));
  await test('18. Customer A reads own saved addresses', 200, () => request('customers/custA/saved_addresses/addrA1', { auth: 'custA' }));
  await test('19. Customer B reads Customer A profile (cross-user read)', 403, () => request('customers/custA', { auth: 'custB' }));
  await test('20. Customer B writes to Customer A cart (cross-user write)', 403, () => request('customers/custA/cart/mainCart', {
    method: 'PATCH',
    auth: 'custB',
    body: { fields: toFirestoreFields({ items: [] }) }
  }));
  await test('21. Customer B reads Customer A saved addresses', 403, () => request('customers/custA/saved_addresses/addrA1', { auth: 'custB' }));

  console.log('\n--- TEST GROUP 3: ROOT /orders CREATION & TAMPERING ---');
  const validOrderPayloadA = {
    orderId: 'ord_live_A1',
    id: 'ord_live_A1',
    customerId: 'custA',
    customerUid: 'custA',
    customerName: 'Customer Alice',
    customerMobile: '+919876543210',
    totalAmount: 220,
    status: 'Order Placed',
    paymentMethod: 'Cash on Delivery (COD)',
    createdAt: '2026-11-24T19:00:00Z',
    items: [{ id: 'dish_biryani', name: 'Special Biryani', price: 220, qty: 1 }]
  };

  await test('22. Customer A creates own root order', 200, () => request('orders/ord_live_A1', {
    method: 'PATCH',
    auth: 'custA',
    body: { fields: toFirestoreFields(validOrderPayloadA) }
  }));

  await test('23. Customer A creates root order with Customer B UID (impersonation)', 403, () => request('orders/ord_live_fake', {
    method: 'PATCH',
    auth: 'custA',
    body: { fields: toFirestoreFields({ ...validOrderPayloadA, orderId: 'ord_live_fake', customerId: 'custB', customerUid: 'custB' }) }
  }));

  await test('24. Customer A reads own root order', 200, () => request('orders/ord_live_A1', { auth: 'custA' }));
  await test('25. Customer B reads Customer A root order', 403, () => request('orders/ord_live_A1', { auth: 'custB' }));

  await test('26. Customer A tampers totalAmount on root order', 403, () => request('orders/ord_live_A1', {
    method: 'PATCH',
    auth: 'custA',
    body: { fields: toFirestoreFields({ ...validOrderPayloadA, totalAmount: 10 }) }
  }));

  await test('27. Customer A tampers status to "Delivered" on root order', 403, () => request('orders/ord_live_A1', {
    method: 'PATCH',
    auth: 'custA',
    body: { fields: toFirestoreFields({ ...validOrderPayloadA, status: 'Delivered' }) }
  }));

  await test('28. Customer A updates delivery address on own root order (valid retry)', 200, () => request('orders/ord_live_A1', {
    method: 'PATCH',
    auth: 'custA',
    body: { fields: toFirestoreFields({ ...validOrderPayloadA, deliveryAddress: 'New Address, Flat 4B' }) }
  }));

  await test('29. Customer A deletes root order', 403, () => request('orders/ord_live_A1', {
    method: 'DELETE',
    auth: 'custA'
  }));

  console.log('\n--- TEST GROUP 4: SELLER /local_orders & /global_orders ---');
  const validSellerOrderA = {
    orderId: 'ord_live_A1',
    id: 'ord_live_A1',
    customerUid: 'custA',
    customerId: 'custA',
    customerName: 'Customer Alice',
    customerPhone: '+919876543210',
    total: 220,
    status: 'Pending Verification',
    createdAt: '2026-11-24T19:00:00Z',
    items: [{ id: 'dish_biryani', name: 'Special Biryani', price: 220, qty: 1 }]
  };

  await test('30. Customer A creates seller local order', 200, () => request('users/seller_restaurant/local_orders/ord_live_A1', {
    method: 'PATCH',
    auth: 'custA',
    body: { fields: toFirestoreFields(validSellerOrderA) }
  }));

  await test('31. Customer A creates seller local order for Customer B (tampering UID)', 403, () => request('users/seller_restaurant/local_orders/ord_fake_b', {
    method: 'PATCH',
    auth: 'custA',
    body: { fields: toFirestoreFields({ ...validSellerOrderA, orderId: 'ord_fake_b', customerUid: 'custB', customerId: 'custB' }) }
  }));

  await test('32. Customer A creates seller local order with status="Delivered"', 403, () => request('users/seller_restaurant/local_orders/ord_tamper_stat', {
    method: 'PATCH',
    auth: 'custA',
    body: { fields: toFirestoreFields({ ...validSellerOrderA, orderId: 'ord_tamper_stat', status: 'Delivered' }) }
  }));

  await test('33. Customer A attempts to update seller local order status to "Accepted"', 403, () => request('users/seller_restaurant/local_orders/ord_live_A1', {
    method: 'PATCH',
    auth: 'custA',
    body: { fields: toFirestoreFields({ ...validSellerOrderA, status: 'Accepted' }) }
  }));

  await test('34. Seller restaurant updates own local order status to "Accepted"', 200, () => request('users/seller_restaurant/local_orders/ord_live_A1', {
    method: 'PATCH',
    auth: 'seller_restaurant',
    body: { fields: toFirestoreFields({ ...validSellerOrderA, status: 'Accepted' }) }
  }));

  await test('35. Seller store updates Seller restaurant local order (seller tampering)', 403, () => request('users/seller_restaurant/local_orders/ord_live_A1', {
    method: 'PATCH',
    auth: 'seller_store',
    body: { fields: toFirestoreFields({ ...validSellerOrderA, status: 'Rejected' }) }
  }));

  await test('36. Customer A reads own seller local order', 200, () => request('users/seller_restaurant/local_orders/ord_live_A1', { auth: 'custA' }));
  await test('37. Customer B reads Customer A seller local order', 403, () => request('users/seller_restaurant/local_orders/ord_live_A1', { auth: 'custB' }));

  console.log('\n--- TEST GROUP 5: ROOT /kitchen_orders & KDS ---');
  const validKitchenOrder = {
    orderId: 'kot_live_A1',
    id: 'kot_live_A1',
    customerUid: 'custA',
    customerId: 'custA',
    sellerId: 'seller_restaurant',
    masterUid: 'seller_restaurant',
    status: 'pending',
    totalAmount: 220,
    items: [{ foodId: 'dish_biryani', name: 'Special Biryani', price: 220, qty: 1 }]
  };

  await test('38. Customer A creates kitchen ticket for approved restaurant', 200, () => request('kitchen_orders/kot_live_A1', {
    method: 'PATCH',
    auth: 'custA',
    body: { fields: toFirestoreFields(validKitchenOrder) }
  }));

  await test('39. Customer A creates kitchen ticket for non-approved/random seller', 403, () => request('kitchen_orders/kot_fake_seller', {
    method: 'PATCH',
    auth: 'custA',
    body: { fields: toFirestoreFields({ ...validKitchenOrder, orderId: 'kot_fake_seller', sellerId: 'unapproved_user', masterUid: 'unapproved_user' }) }
  }));

  await test('40. Customer A creates kitchen ticket with mismatched masterUid and sellerId', 403, () => request('kitchen_orders/kot_mismatch', {
    method: 'PATCH',
    auth: 'custA',
    body: { fields: toFirestoreFields({ ...validKitchenOrder, orderId: 'kot_mismatch', sellerId: 'seller_restaurant', masterUid: 'seller_store' }) }
  }));

  await test('41. Customer A creates kitchen ticket with status="ready" (tampering status)', 403, () => request('kitchen_orders/kot_tamper_ready', {
    method: 'PATCH',
    auth: 'custA',
    body: { fields: toFirestoreFields({ ...validKitchenOrder, orderId: 'kot_tamper_ready', status: 'ready' }) }
  }));

  await test('42. Customer A attempts to update kitchen ticket status to "ready"', 403, () => request('kitchen_orders/kot_live_A1', {
    method: 'PATCH',
    auth: 'custA',
    body: { fields: toFirestoreFields({ ...validKitchenOrder, status: 'ready' }) }
  }));

  await test('43. Restaurant seller updates kitchen ticket status to "cooking"', 200, () => request('kitchen_orders/kot_live_A1', {
    method: 'PATCH',
    auth: 'seller_restaurant',
    body: { fields: toFirestoreFields({ ...validKitchenOrder, status: 'cooking' }) }
  }));

  await test('44. Other seller (seller_store) updates restaurant kitchen ticket', 403, () => request('kitchen_orders/kot_live_A1', {
    method: 'PATCH',
    auth: 'seller_store',
    body: { fields: toFirestoreFields({ ...validKitchenOrder, status: 'ready' }) }
  }));

  await test('45. Customer A reads own kitchen ticket', 200, () => request('kitchen_orders/kot_live_A1', { auth: 'custA' }));
  await test('46. Customer B reads Customer A kitchen ticket', 403, () => request('kitchen_orders/kot_live_A1', { auth: 'custB' }));

  console.log('\n--- TEST GROUP 6: ROOT /delivery_orders & DRIVER ASSIGNMENT ---');
  const validDeliveryOrder = {
    orderId: 'del_live_A1',
    id: 'del_live_A1',
    customerId: 'custA',
    customerUid: 'custA',
    sellerId: 'seller_restaurant',
    shopId: 'seller_restaurant',
    deliveryStatus: 'unassigned',
    totalAmount: 220
  };

  await test('47. Customer A creates delivery order for approved seller', 200, () => request('delivery_orders/del_live_A1', {
    method: 'PATCH',
    auth: 'custA',
    body: { fields: toFirestoreFields(validDeliveryOrder) }
  }));

  await test('48. Customer A assigns driver1 on create (driver tampering on create)', 403, () => request('delivery_orders/del_fake_driver', {
    method: 'PATCH',
    auth: 'custA',
    body: { fields: toFirestoreFields({ ...validDeliveryOrder, orderId: 'del_fake_driver', deliveryBoyId: 'driver1' }) }
  }));

  await test('49. Customer A creates delivery order for fake seller', 403, () => request('delivery_orders/del_fake_shop', {
    method: 'PATCH',
    auth: 'custA',
    body: { fields: toFirestoreFields({ ...validDeliveryOrder, orderId: 'del_fake_shop', sellerId: 'ghost_shop', shopId: 'ghost_shop' }) }
  }));

  await test('50. Customer A attempts to update delivery order status to "delivered"', 403, () => request('delivery_orders/del_live_A1', {
    method: 'PATCH',
    auth: 'custA',
    body: { fields: toFirestoreFields({ ...validDeliveryOrder, deliveryStatus: 'delivered' }) }
  }));

  await test('51. Seller assigns driver1 to delivery order', 200, () => request('delivery_orders/del_live_A1', {
    method: 'PATCH',
    auth: 'seller_restaurant',
    body: { fields: toFirestoreFields({ ...validDeliveryOrder, deliveryBoyId: 'driver1', deliveryStatus: 'assigned' }) }
  }));

  await test('52. Assigned driver1 updates status to "out_for_delivery"', 200, () => request('delivery_orders/del_live_A1', {
    method: 'PATCH',
    auth: 'driver1',
    body: { fields: toFirestoreFields({ ...validDeliveryOrder, deliveryBoyId: 'driver1', deliveryStatus: 'out_for_delivery' }) }
  }));

  await test('53. Assigned driver1 tampers totalAmount on delivery order', 403, () => request('delivery_orders/del_live_A1', {
    method: 'PATCH',
    auth: 'driver1',
    body: { fields: toFirestoreFields({ ...validDeliveryOrder, deliveryBoyId: 'driver1', deliveryStatus: 'out_for_delivery', totalAmount: 500 }) }
  }));

  await test('54. Unauthorized driver2 updates delivery order', 403, () => request('delivery_orders/del_live_A1', {
    method: 'PATCH',
    auth: 'driver2',
    body: { fields: toFirestoreFields({ ...validDeliveryOrder, deliveryBoyId: 'driver1', deliveryStatus: 'delivered' }) }
  }));

  await test('55. Customer A reads own delivery order', 200, () => request('delivery_orders/del_live_A1', { auth: 'custA' }));
  await test('56. Customer B reads Customer A delivery order', 403, () => request('delivery_orders/del_live_A1', { auth: 'custB' }));
  await test('57. Any user deletes delivery order', 403, () => request('delivery_orders/del_live_A1', {
    method: 'DELETE',
    auth: 'driver1'
  }));

  console.log('\n===============================================================');
  console.log(`TEST RESULTS: ${passed} PASSED, ${failed} FAILED (TOTAL: ${passed + failed})`);
  console.log('===============================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runTestSuite().catch(err => {
  console.error('Test execution error:', err);
  process.exit(1);
});
