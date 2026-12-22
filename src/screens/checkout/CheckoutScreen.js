import React, { useState, useContext, useEffect, useCallback } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  TextInput, 
  TouchableOpacity, 
  ScrollView, 
  Alert, 
  ActivityIndicator,
  Keyboard,
  Platform,
  StatusBar,
  BackHandler
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AuthContext } from '../../context/AuthContext';
import {
  deleteDoc,
  doc,
  getDoc,
  getFirestore,
  setDoc,
} from '@react-native-firebase/firestore';
import AppHeader from '../../components/layout/AppHeader';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { PrimaryButton, SectionHeader, KeyboardAwareScrollView } from '../../components/ui';
import { colors, radius, shadow, spacing, type } from '../../theme/tokens';
import {
  fetchUserSavedAddresses,
  getCachedLocation,
  isShopWithinRadius,
  isValidConfirmedLocation,
  normalizeAddressPayload,
  normalizeAddressTag,
  saveActiveLocation,
} from '../../services/locationService';
import { DeliveryLocationFlowModal } from '../../components/liquidGlass/AddressManagementModals';

export default function CheckoutScreen({ route, navigation }) {
  const db = getFirestore();
  const { user, customerData, clearCart } = useContext(AuthContext);
  
  const { amount, cartItems } = route.params || { amount: 0, cartItems: {} };
  const [selectedAddressObj, setSelectedAddressObj] = useState(
    customerData?.address && isValidConfirmedLocation(customerData.address)
      ? normalizeAddressPayload(customerData.address)
      : null
  );
  const [savedAddresses, setSavedAddresses] = useState([]);
  const [isAddressModalVisible, setIsAddressModalVisible] = useState(false);
  const [addressModalStep, setAddressModalStep] = useState('select');
  const [ineligibleLocalShops, setIneligibleLocalShops] = useState([]);
  const [checkingEligibility, setCheckingEligibility] = useState(false);

  const initialAddrText =
    selectedAddressObj?.formattedAddress ||
    customerData?.address?.formattedAddress ||
    customerData?.address?.googleFormattedAddress ||
    customerData?.address?.formatted_address ||
    '';
  const [address, setAddress] = useState(initialAddrText);
  const [phone, setPhone] = useState(customerData?.mobile || selectedAddressObj?.receiverPhone || '');
  const [orderLoading, setOrderLoading] = useState(false);
  const [isOrderSuccess, setIsOrderSuccess] = useState(false);

  useEffect(() => {
    if (!user) {
      navigation.navigate('Login', {
        returnRoute: 'CheckoutScreen',
        returnParams: { amount, cartItems },
      });
    }
  }, [user, navigation, amount, cartItems]);

  // Load confirmed active address & saved addresses on mount
  const loadAddresses = useCallback(async () => {
    try {
      const [cached, list] = await Promise.all([
        getCachedLocation(),
        fetchUserSavedAddresses(user?.uid),
      ]);
      const validList = Array.isArray(list) ? list : [];
      setSavedAddresses(validList);
      const preferred =
        (cached && isValidConfirmedLocation(cached) ? cached : null) ||
        (customerData?.address && isValidConfirmedLocation(customerData.address)
          ? normalizeAddressPayload(customerData.address)
          : null) ||
        validList.find(a => a.isDefault) ||
        validList[0] ||
        null;
      if (preferred) {
        setSelectedAddressObj(preferred);
        setAddress(preferred.formattedAddress || preferred.fullAddress || '');
        if (!phone && (preferred.receiverPhone || customerData?.mobile)) {
          setPhone(preferred.receiverPhone || customerData?.mobile || '');
        }
      }
    } catch (e) {
      console.log('Checkout address load note:', e?.message);
    }
  }, [user?.uid, customerData?.address, customerData?.mobile]);

  useEffect(() => {
    loadAddresses();
  }, [loadAddresses]);

  // Recalculate local shop eligibility (3 km / city match) whenever delivery address or cart changes
  const recalculateLocalEligibility = useCallback(
    async candidateAddr => {
      const targetLoc = candidateAddr || selectedAddressObj;
      if (!targetLoc || !isValidConfirmedLocation(targetLoc)) {
        setIneligibleLocalShops([]);
        return [];
      }
      const cartArray = Object.values(cartItems || {});
      const localItems = cartArray.filter(
        it => String(it?.marketType || 'local').toLowerCase() !== 'global'
      );
      if (localItems.length === 0) {
        setIneligibleLocalShops([]);
        return [];
      }

      const uniqueLocalShopIds = [
        ...new Set(localItems.map(it => it.shopId || it.sellerId).filter(Boolean)),
      ];
      if (uniqueLocalShopIds.length === 0) {
        setIneligibleLocalShops([]);
        return [];
      }

      setCheckingEligibility(true);
      try {
        const ineligible = [];
        for (const sId of uniqueLocalShopIds) {
          try {
            const sellerSnap = await getDoc(doc(db, 'users', String(sId)));
            if (!sellerSnap.exists()) continue;
            const sData = sellerSnap.data() || {};
            const check = isShopWithinRadius(targetLoc, sData, 3);
            if (!check.eligible) {
              ineligible.push({
                shopId: sId,
                shopName:
                  sData.shopName ||
                  sData.name ||
                  localItems.find(it => (it.shopId || it.sellerId) === sId)?.shopName ||
                  'Local Shop',
                distanceKm: check.distanceKm,
              });
            }
          } catch (innerErr) {
            console.log('Shop eligibility check note:', innerErr?.message);
          }
        }
        setIneligibleLocalShops(ineligible);
        return ineligible;
      } finally {
        setCheckingEligibility(false);
      }
    },
    [cartItems, db, selectedAddressObj]
  );

  useEffect(() => {
    recalculateLocalEligibility(selectedAddressObj);
  }, [selectedAddressObj, recalculateLocalEligibility]);

  const handleSelectCheckoutAddress = async chosenAddr => {
    const normalized = normalizeAddressPayload({ ...chosenAddr, isConfirmed: true });
    setSelectedAddressObj(normalized);
    setAddress(normalized.formattedAddress || normalized.fullAddress || '');
    if (normalized.receiverPhone) {
      setPhone(normalized.receiverPhone);
    }
    await saveActiveLocation(user?.uid, normalized, {
      addToSavedList: false,
      updateCustomerAddress: false,
    });
    loadAddresses();
    const ineligible = await recalculateLocalEligibility(normalized);
    if (ineligible.length > 0) {
      const names = ineligible
        .map(s => `${s.shopName}${s.distanceKm != null ? ` (${s.distanceKm} km away)` : ''}`)
        .join(', ');
      Alert.alert(
        'Store Out of Local Range',
        `The selected delivery address is outside the 3 km local delivery zone for: ${names}. Choose another address or switch cart items before ordering.`
      );
    }
  };

  // 💡 ஆர்டர் வெற்றியடைந்த பிறகு மொபைல் பேக் பட்டன் அழுத்தினால் முந்தைய பக்கங்களுக்குப் போவதைத் தடுக்கிறது
  useEffect(() => {
    const backAction = () => { 
      if (isOrderSuccess) { 
        navigation.reset({
          index: 0,
          routes: [{ name: 'CustomerHome' }],
        });
        return true;
      }
      return false;
    };

    const backHandler = BackHandler.addEventListener(
      'hardwareBackPress',
      backAction
    );

    return () => backHandler.remove();
  }, [isOrderSuccess]);

const handlePlaceOrder = async () => {
  if (!user?.uid) {
    Alert.alert('Error', 'Please login before placing an order.');
    return;
  }

  if (!address?.trim() || !phone?.trim()) {
    Alert.alert('Delivery Address Required', 'Please select or enter a confirmed delivery address and mobile number.');
    return;
  }

  if (!selectedAddressObj || !isValidConfirmedLocation(selectedAddressObj)) {
    Alert.alert(
      'Confirm Delivery Location',
      'Please confirm your delivery address with exact location pin before placing an order.',
      [
        {
          text: 'Select Address',
          onPress: () => {
            setAddressModalStep('select');
            setIsAddressModalVisible(true);
          },
        },
      ]
    );
    return;
  }

  if (ineligibleLocalShops.length > 0) {
    const names = ineligibleLocalShops
      .map(s => `${s.shopName}${s.distanceKm != null ? ` (${s.distanceKm} km)` : ''}`)
      .join(', ');
    Alert.alert(
      'Address Outside Local Shop Zone',
      `Your selected address is outside the 3 km local delivery radius for: ${names}. Please change address or update your cart.`
    );
    return;
  }

  const cartArray = Object.values(cartItems || {});

  if (cartArray.length === 0) {
    Alert.alert('Error', 'Your cart is empty.');
    return;
  }

  setOrderLoading(true);

  try {
    // --------------------------------
    // 1. Generate Order ID
    // --------------------------------
    const rawOrderId = Math.floor(
      100000 + Math.random() * 900000
    );

    const mainOrderId = `KADAI-${rawOrderId}`;
    const timestamp = new Date().toISOString();

    // --------------------------------
    // 2. Group by SHOP + MARKET MODE
    // --------------------------------
    const shopGroups = cartArray.reduce((acc, item) => {
      const sellerId = item.shopId || item.sellerId || 'default_shop';

      const marketType =
        String(
          item.marketType || item.marketMode || item.deliveryScope || 'local',
        ).trim().toLowerCase() === 'global'
          ? 'global'
          : 'local';

      const groupKey = `${sellerId}_${marketType}`;

      if (!acc[groupKey]) {
        acc[groupKey] = {
          shopId: sellerId,
          marketType,
          shopName: item.shopName || 'POS Store',
          items: [],
          shopTotal: 0,
        };
      }

      acc[groupKey].items.push({
        id: item.id,
        itemName: item.name,
        itemNo: item.itemNo,
        price: Number(item.price || 0),
        qty: Number(item.qty || 0),
        img: item.img || '',
        marketType,
      });

      acc[groupKey].shopTotal +=
        Number(item.price || 0) *
        Number(item.qty || 0);

      return acc;
    }, {});

    console.log(
      '🔥 SHOP GROUPS:',
      JSON.stringify(shopGroups, null, 2)
    );

    const hasRestaurantItems = cartArray.some(
      it => it.isRestaurant === true || 
            String(it.orderType || '').toLowerCase() === 'restaurant' ||
            String(it.shopType || '').toLowerCase() === 'restaurant'
    );

    const orderedShops = Object.values(shopGroups).map(shop => ({
      shopId: shop.shopId,
      shopName: shop.shopName,
      marketType: shop.marketType,
      subTotal: shop.shopTotal,
      items: shop.items,
      isRestaurant: hasRestaurantItems,
      orderType: hasRestaurantItems ? 'restaurant' : 'shop',
      shopType: hasRestaurantItems ? 'Restaurant' : 'Store',
      status: 'Order Placed',
      lastStatus: null,
      pendingMessage: null,
      pendingUntil: null,
    }));

    const customerOrderData = {
      orderId: mainOrderId,
      id: mainOrderId,
      customerUid: user.uid,
      customerId: user.uid,
      customerName: selectedAddressObj?.receiverName || customerData?.name || 'Smart Customer',
      customerEmail: user.email || '',
      customerPhone: phone,
      deliveryAddress: address,
      deliveryAddressDetails: {
        ...selectedAddressObj,
        formattedAddress: address,
      },
      addressTag: selectedAddressObj?.customLabel || selectedAddressObj?.tag || 'Home',
      deliveryLat: selectedAddressObj?.lat ?? null,
      deliveryLon: selectedAddressObj?.lon ?? null,
      totalAmount: Number(amount || 0),
      paymentMethod: 'Cash on Delivery (COD)',
      paymentStatus: 'Pay on Delivery',
      status: 'Order Placed',
      createdAt: timestamp,
      orderedShops,
      items: cartArray,
      isRestaurant: hasRestaurantItems,
      orderType: hasRestaurantItems ? 'restaurant' : 'shop',
      shopType: hasRestaurantItems ? 'Restaurant' : 'Store',
    };

    const customerOrderRef = doc(db, 'customers', user.uid, 'orders', mainOrderId);
    await setDoc(customerOrderRef, customerOrderData);

    // Root orders mirror write for tracking and delivery assignment
    try {
      await setDoc(doc(db, 'orders', mainOrderId), customerOrderData, { merge: true });
    } catch (rootErr) {
      console.log('Root orders write note:', rootErr?.message);
    }

    console.log(
      '✅ CUSTOMER ORDER CREATED:',
      mainOrderId
    );

    // --------------------------------
    // 5. Create seller orders
    // --------------------------------
    for (const groupKey of Object.keys(shopGroups)) {
      const currentShop = shopGroups[groupKey];
      const sellerId = currentShop.shopId;
      const isGlobal = currentShop.marketType === 'global';
      const orderCollection = isGlobal ? 'global_orders' : 'local_orders';
      const isRestGroup = currentShop.items?.some(it => it.isRestaurant) || hasRestaurantItems;

      const sellerOrderRef = doc(db, 'users', sellerId, orderCollection, mainOrderId);
      await setDoc(sellerOrderRef, {
        orderId: mainOrderId,
        id: mainOrderId,
        customerUid: user.uid,
        customerName: selectedAddressObj?.receiverName || customerData?.name || 'Smart Customer',
        customerEmail: user.email || '',
        customerPhone: phone,
        deliveryAddress: address,
        deliveryAddressDetails: {
          ...selectedAddressObj,
          formattedAddress: address,
        },
        addressTag: selectedAddressObj?.customLabel || selectedAddressObj?.tag || 'Home',
        deliveryLat: selectedAddressObj?.lat ?? null,
        deliveryLon: selectedAddressObj?.lon ?? null,
        marketType: currentShop.marketType,
        isGlobalMode: isGlobal,
        deliveryScope: isGlobal ? 'global' : 'local',
        status: 'Pending Verification',
        createdAt: timestamp,
        total: currentShop.shopTotal,
        items: currentShop.items,
        isRestaurant: isRestGroup,
        orderType: isRestGroup ? 'restaurant' : 'shop',
        shopType: isRestGroup ? 'Restaurant' : 'Store',
      });

      // Dual-write to restaurant kitchen_orders collection for kitchen display / KDS
      if (isRestGroup) {
        const kotPayload = {
          orderNumber: mainOrderId,
          orderId: mainOrderId,
          id: mainOrderId,
          customerUid: user.uid,
          customerId: user.uid,
          sellerId: String(sellerId),
          masterUid: String(sellerId),
          tableNo: 'Online Food Delivery',
          waiterId: 'online_buyer',
          waiterName: customerData?.name || 'Online Customer',
          items: currentShop.items.map((it, idx) => ({
            foodId: String(it.id || it.foodId || `dish_${idx}`),
            name: String(it.name || it.itemName || 'Dish'),
            price: Number(it.price || 0),
            qty: Math.max(1, Number(it.qty || 1)),
            dietType: it.dietType || null,
            notes: it.notes || '',
          })),
          status: 'pending',
          orderType: 'restaurant',
          isRestaurant: true,
          customerName: selectedAddressObj?.receiverName || customerData?.name || 'Smart Customer',
          customerPhone: phone,
          deliveryAddress: address,
          deliveryLat: selectedAddressObj?.lat ?? null,
          deliveryLon: selectedAddressObj?.lon ?? null,
          totalAmount: currentShop.shopTotal,
          totalItems: currentShop.items.reduce((sum, i) => sum + (Number(i.qty) || 1), 0),
          createdAt: timestamp,
        };
        try {
          await setDoc(doc(db, 'users', sellerId, 'kitchen_orders', mainOrderId), kotPayload);
          await setDoc(doc(db, 'kitchen_orders', mainOrderId), kotPayload);
        } catch (kotErr) {
          console.log('KOT dual-write note:', kotErr?.message);
        }
      }

      console.log(
        `✅ SELLER ORDER CREATED: users/${sellerId}/${orderCollection}/${mainOrderId}`
      );
    }

    // Save to local cache for instant live tracking
    try {
      await AsyncStorage.setItem('@kadai_last_order', JSON.stringify(customerOrderData));
    } catch (e) {}

    const cartRef = doc(db, 'customers', user.uid, 'cart', 'mainCart');

await deleteDoc(cartRef);

    // --------------------------------
    // 7. Success
    // --------------------------------
    setOrderLoading(false);
    setIsOrderSuccess(true);

    Alert.alert(
      '🎉 Order Successful!',
      'Your multi-store orders have been successfully placed.',
      [
        {
          text: 'Track Live Status ➔',
          onPress: () => {
            navigation.reset({
              index: 1,
              routes: [
                { name: 'CustomerHome' },
                {
                  name: 'TrackOrderScreen',
                  params: {
                    orderId: mainOrderId,
                  },
                },
              ],
            });
          },
        },
      ],
      { cancelable: false }
    );

  } catch (error) {

    setOrderLoading(false);

    console.log(
      '❌ ORDER PROCESSING ERROR =',
      error
    );

    console.log(
      '❌ ERROR CODE =',
      error?.code
    );

    console.log(
      '❌ ERROR MESSAGE =',
      error?.message
    );

    Alert.alert(
      'Order Failed',
      `${error?.code || 'unknown-error'}\n\n${
        error?.message ||
        'Something went wrong while syncing with cloud database.'
      }`
    );
  }
};

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <View style={styles.container}>
        {/* ✅ பிக்ஸ் செய்யப்பட்ட புதிய பிரீமியம் ஹெடர் பார் */}
        <AppHeader
          title="Delivery & Payment"
          navigation={navigation}
          showBack={true}
        />

        <KeyboardAwareScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 40 }}>
          {/* Shipping & Selected Address Management */}
          <View style={styles.section}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
              <SectionHeader title="Delivery details" />
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <TouchableOpacity
                  onPress={() => {
                    setAddressModalStep('add_details');
                    setIsAddressModalVisible(true);
                  }}
                >
                  <Text style={{ color: colors.brand, fontWeight: '700', fontSize: 13 }}>
                    {selectedAddressObj ? 'Edit / Add' : '+ Add Address'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => {
                    setAddressModalStep('select');
                    setIsAddressModalVisible(true);
                  }}
                >
                  <Text style={{ color: colors.brand, fontWeight: '700', fontSize: 13 }}>
                    Change Address
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Quick Saved Address Chips (Home / Office / Other) */}
            {savedAddresses.length > 0 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ marginBottom: 10 }}
                contentContainerStyle={{ gap: 8 }}
              >
                {savedAddresses.map(item => {
                  const tagText = item.customLabel || normalizeAddressTag(item.tag || item.locationType || 'Home');
                  const isActive =
                    selectedAddressObj?.id === item.id ||
                    (selectedAddressObj?.formattedAddress &&
                      selectedAddressObj.formattedAddress === item.formattedAddress);
                  return (
                    <TouchableOpacity
                      key={item.id}
                      onPress={() => handleSelectCheckoutAddress(item)}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: 10,
                        borderWidth: 1.2,
                        borderColor: isActive ? colors.brand : colors.border,
                        backgroundColor: isActive ? colors.brandSoft : colors.canvas,
                        gap: 5,
                      }}
                    >
                      <Ionicons
                        name={tagText === 'Office' ? 'briefcase-outline' : tagText === 'Home' ? 'home-outline' : 'location-outline'}
                        size={14}
                        color={isActive ? colors.brand : colors.muted}
                      />
                      <Text style={{ fontSize: 12.5, fontWeight: '700', color: isActive ? colors.brand : colors.ink }}>
                        {tagText}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            )}

            {/* Selected Structured Address Card */}
            {selectedAddressObj ? (
              <View
                style={{
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderRadius: radius.md,
                  padding: 12,
                  backgroundColor: colors.canvas,
                  marginBottom: 12,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <View style={{ backgroundColor: colors.brandSoft, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 }}>
                      <Text style={{ fontSize: 11, fontWeight: '800', color: colors.brand }}>
                        {selectedAddressObj.customLabel || normalizeAddressTag(selectedAddressObj.tag)}
                      </Text>
                    </View>
                    {selectedAddressObj.isDefault && (
                      <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#059669' }}>DEFAULT</Text>
                    )}
                  </View>
                  {selectedAddressObj.lat != null && selectedAddressObj.lon != null && (
                    <Text style={{ fontSize: 10.5, color: colors.muted }}>
                      GPS Pin Verified
                    </Text>
                  )}
                </View>
                <Text style={{ fontSize: 13.5, fontWeight: '600', color: colors.ink, lineHeight: 19 }}>
                  {selectedAddressObj.formattedAddress || address}
                </Text>
                {[selectedAddressObj.city, selectedAddressObj.district, selectedAddressObj.state, selectedAddressObj.pincode]
                  .filter(Boolean)
                  .length > 0 && (
                  <Text style={{ fontSize: 12, color: colors.muted, marginTop: 3 }}>
                    {[selectedAddressObj.city, selectedAddressObj.district, selectedAddressObj.state, selectedAddressObj.pincode]
                      .filter(Boolean)
                      .join(', ')}
                  </Text>
                )}
              </View>
            ) : (
              <TouchableOpacity
                onPress={() => {
                  setAddressModalStep('select');
                  setIsAddressModalVisible(true);
                }}
                style={{
                  borderWidth: 1,
                  borderStyle: 'dashed',
                  borderColor: colors.brand,
                  borderRadius: radius.md,
                  padding: 14,
                  alignItems: 'center',
                  marginBottom: 12,
                }}
              >
                <Text style={{ color: colors.brand, fontWeight: '700', fontSize: 13.5 }}>
                  + Select Confirmed Delivery Address
                </Text>
              </TouchableOpacity>
            )}

            {checkingEligibility ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 }}>
                <ActivityIndicator size="small" color={colors.brand} />
                <Text style={{ fontSize: 12, color: colors.muted }}>Checking local store delivery availability...</Text>
              </View>
            ) : ineligibleLocalShops.length > 0 ? (
              <View
                style={{
                  backgroundColor: '#FEF2F2',
                  borderColor: '#FECACA',
                  borderWidth: 1,
                  borderRadius: radius.md,
                  padding: 10,
                  marginBottom: 12,
                }}
              >
                <Text style={{ fontSize: 12.5, fontWeight: '700', color: '#B91C1C' }}>
                  Outside 3 km Local Delivery Zone
                </Text>
                <Text style={{ fontSize: 12, color: '#991B1B', marginTop: 2 }}>
                  {ineligibleLocalShops.map(s => `${s.shopName}${s.distanceKm != null ? ` (${s.distanceKm} km)` : ''}`).join(', ')} cannot deliver to this address. Change address to proceed.
                </Text>
              </View>
            ) : null}

            <TextInput 
              style={[styles.input, { height: 50 }]} 
              value={phone} 
              onChangeText={setPhone} 
              placeholder="Active Mobile Number for Delivery"
              keyboardType="phone-pad"
              returnKeyType="done"
              onSubmitEditing={() => Keyboard.dismiss()}
              placeholderTextColor="#999"
            />
          </View>

          {/* Payment Selection */}
          <View style={styles.section}>
            <SectionHeader title="Payment method" />
            <View style={styles.codBox}>
              <View style={styles.paymentIcon}><Icon name="cash" size={21} color={colors.brand} /></View>
              <View style={{ marginLeft: 12, flex: 1 }}>
                <Text style={styles.codTitle}>Cash on Delivery (COD)</Text>
                <Text style={styles.codSub}>Pay securely with cash upon receiving delivery.</Text>
              </View>
              <View style={styles.iosRadioActive}>
                <View style={styles.iosRadioInnerDot} />
              </View>
            </View>

            {[
              { key: 'UPI', label: 'UPI', sub: 'Google Pay, PhonePe, Paytm', icon: 'qrcode-scan' },
              { key: 'CreditCard', label: 'Credit Card', sub: 'Visa, MasterCard, RuPay', icon: 'credit-card-outline' },
              { key: 'DebitCard', label: 'Debit Card', sub: 'All major bank debit cards', icon: 'credit-card-chip-outline' },
            ].map(method => (
              <View
                key={method.key}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  padding: spacing.md,
                  marginTop: 10,
                  borderRadius: radius.md,
                  borderWidth: 1,
                  borderColor: colors.border,
                  backgroundColor: colors.canvas,
                  opacity: 0.65,
                }}
              >
                <View style={[styles.paymentIcon, { backgroundColor: '#F1F5F9' }]}>
                  <Icon name={method.icon} size={20} color={colors.muted} />
                </View>
                <View style={{ marginLeft: 12, flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <Text style={[styles.codTitle, { color: colors.muted }]}>{method.label}</Text>
                    <View
                      style={{
                        backgroundColor: '#E2E8F0',
                        paddingHorizontal: 8,
                        paddingVertical: 3,
                        borderRadius: 999,
                      }}
                    >
                      <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#475569' }}>
                        Coming Soon
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.codSub}>{method.sub}</Text>
                </View>
              </View>
            ))}
          </View>

          {/* Final Total Summary */}
          <View style={styles.summaryBox}>
            <SectionHeader title="Order summary" />
            <View style={styles.row}>
              <Text style={styles.label}>Items Subtotal:</Text>
              <Text style={styles.val}>₹{amount.toLocaleString('en-IN')}</Text>
            </View>
            <View style={[styles.row, { borderTopWidth: 1, borderColor: '#eee', paddingTop: 12, marginTop: 10 }]}>
              <Text style={styles.totalLabel}>Gross Payable Total:</Text>
              <Text style={styles.totalVal}>₹{amount.toLocaleString('en-IN')}</Text>
            </View>
          </View>

          <PrimaryButton title="Place order" icon="arrow-right" onPress={handlePlaceOrder} loading={orderLoading} style={styles.placeOrderBtn} />
        </KeyboardAwareScrollView>
      </View>

      <DeliveryLocationFlowModal
        visible={isAddressModalVisible}
        initialStep={addressModalStep}
        onClose={() => setIsAddressModalVisible(false)}
        activeLocation={selectedAddressObj}
        onSelectLocation={handleSelectCheckoutAddress}
        userId={user?.uid}
        isDarkMode={false}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.dark },
  container: { flex: 1, backgroundColor: colors.canvas },
  section: { 
    backgroundColor: colors.surface, padding: spacing.lg, marginHorizontal: spacing.md, marginTop: spacing.md, borderRadius: radius.lg, ...shadow.card
  },
  sectionTitle: { ...type.cardTitle, color: colors.ink, marginBottom: 12 },
  input: { 
    borderWidth: 1, 
    borderColor: colors.border, borderRadius: radius.md, padding: 12, backgroundColor: colors.canvas, color: colors.ink,
    marginBottom: 12, 
    textAlignVertical: 'top',
    fontSize: 14
  },
  codBox: { 
    flexDirection: 'row', 
    backgroundColor: colors.brandSoft, padding: spacing.md, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.brand,
    alignItems: 'center' 
  },
  paymentIcon: { width: 40, height: 40, borderRadius: radius.pill, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  codTitle: { ...type.cardTitle, color: colors.ink }, codSub: { ...type.label, fontWeight: '400', color: colors.muted, marginTop: 2 },
  iosRadioActive: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.8,
    borderColor: colors.brand,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 10,
  },
  iosRadioInnerDot: {
    width: 8.5,
    height: 8.5,
    borderRadius: 4.25,
    backgroundColor: '#FFFFFF',
  },
  summaryBox: { 
    backgroundColor: colors.surface, padding: spacing.lg, marginHorizontal: spacing.md, marginTop: spacing.md, borderRadius: radius.lg, ...shadow.card
  },
  summaryTitle: { ...type.cardTitle, color: colors.ink, marginBottom: 12 }, row: { flexDirection: 'row', justifyContent: 'space-between', marginVertical: 5 }, label: { ...type.body, color: colors.muted }, val: { ...type.body, fontWeight: '600', color: colors.ink }, totalLabel: { ...type.cardTitle, color: colors.ink }, totalVal: { ...type.title, color: colors.brand }, placeOrderBtn: { marginHorizontal: spacing.md, marginTop: spacing.xl, marginBottom: spacing.xxl }
});
