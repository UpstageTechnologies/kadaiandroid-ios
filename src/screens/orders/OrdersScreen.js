import React, { useEffect, useState, useContext } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  FlatList, 
  TouchableOpacity, 
  StatusBar,
  Image,
  Modal,
  ScrollView,
  Pressable
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  collection,
  getFirestore,
  onSnapshot,
} from '@react-native-firebase/firestore';
import AppHeader from '../../components/layout/AppHeader';

import { AuthContext } from '../../context/AuthContext';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { EmptyState, OrdersSkeleton, StatusBadge } from '../../components/ui';
import { colors, radius, shadow, spacing, type } from '../../theme/tokens';

/**
 * Robust helper to strictly distinguish Restaurant Food Orders from Regular Shop Orders.
 * An order is classified as a Restaurant Order if any of these conditions are met:
 * 1. order.orderType === 'restaurant'
 * 2. order.isRestaurant === true
 * 3. order.shopType === 'Restaurant'
 * 4. Any orderedShop has shopType === 'Restaurant' or isRestaurant === true
 * 5. Any item in the order has isRestaurant === true or dietType != null
 */
export const isRestaurantOrder = (order) => {
  if (!order) return false;
  if (order.isRestaurant === true) return true;
  if (String(order.orderType || '').toLowerCase() === 'restaurant') return true;
  if (String(order.shopType || '').toLowerCase() === 'restaurant') return true;
  if (Array.isArray(order.orderedShops) && order.orderedShops.some(s => 
    s.isRestaurant === true || 
    String(s.shopType || '').toLowerCase() === 'restaurant' ||
    String(s.orderType || '').toLowerCase() === 'restaurant'
  )) return true;
  if (Array.isArray(order.items) && order.items.some(it => 
    it.isRestaurant === true || 
    String(it.orderType || '').toLowerCase() === 'restaurant' ||
    String(it.shopType || '').toLowerCase() === 'restaurant' ||
    it.dietType != null
  )) return true;
  return false;
};

export default function OrdersScreen({ navigation }) {
  const db = getFirestore();
  const { user } = useContext(AuthContext);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [currentMode, setCurrentMode] = useState('local');
  const [activeTab, setActiveTab] = useState('shop'); // 'shop' | 'restaurant'
  const [selectedReceiptOrder, setSelectedReceiptOrder] = useState(null);
  const [language, setLanguage] = useState('en');

  // Load language preference
  useEffect(() => {
    AsyncStorage.getItem('@kadai_language')
      .then(lang => {
        if (lang === 'ta' || lang === 'en') setLanguage(lang);
      })
      .catch(() => {});
  }, []);

  const isTamil = language === 'ta';

  useEffect(() => {
    let unsubscribe = null;
    let isMounted = true;

    const loadCustomerOrders = async () => {
      if (!user) {
        if (isMounted) setLoading(false);
        return;
      }

      try {
        setLoading(true);

        const ordersRef = collection(db, 'customers', user.uid, 'orders');

        unsubscribe = onSnapshot(
          ordersRef,
          snapshot => {
            if (!isMounted) return;

            const data = snapshot.docs.map(doc => ({
              id: doc.id,
              ...doc.data(),
            }));

            // Latest orders first
            data.sort((a, b) => {
              const dateA = a.createdAt
                ? new Date(a.createdAt).getTime()
                : 0;

              const dateB = b.createdAt
                ? new Date(b.createdAt).getTime()
                : 0;

              return dateB - dateA;
            });

            setOrders(data);
            setLoading(false);
          },
          error => {
            console.log('Customer orders fetch error:', error);
            if (isMounted) setLoading(false);
          }
        );
      } catch (error) {
        console.log('Customer orders error:', error);
        if (isMounted) setLoading(false);
      }
    };

    loadCustomerOrders();

    return () => {
      isMounted = false;
      if (unsubscribe) {
        unsubscribe();
      }
    };
  }, [db, user]);

  // Strict Separation: Shop Orders vs Restaurant Orders
  const shopOrders = orders.filter(o => !isRestaurantOrder(o));
  const restaurantOrders = orders.filter(o => isRestaurantOrder(o));

  // Get Restaurant Status styling and label
  const getRestaurantStatusMeta = (status) => {
    const s = String(status || '').toLowerCase().trim();
    if (s.includes('deliver') || s === 'completed') {
      return {
        label: isTamil ? 'டெலிவரி செய்யப்பட்டது ✨' : 'Delivered ✨',
        color: '#10B981',
        bgColor: '#ECFDF5',
        borderColor: '#A7F3D0',
        icon: 'checkmark-circle'
      };
    }
    if (s.includes('out') || s.includes('transit') || s.includes('way')) {
      return {
        label: isTamil ? 'டெலிவரிக்கு புறப்பட்டது 🛵' : 'Out For Delivery 🛵',
        color: '#2563EB',
        bgColor: '#EFF6FF',
        borderColor: '#BFDBFE',
        icon: 'bicycle'
      };
    }
    if (s.includes('ready') || s.includes('pack')) {
      return {
        label: isTamil ? 'உணவு தயார் 🍱' : 'Food Ready for Pickup 🍱',
        color: '#06B6D4',
        bgColor: '#ECFEFF',
        borderColor: '#A5F3FC',
        icon: 'fast-food'
      };
    }
    if (s.includes('prepar') || s.includes('cook')) {
      return {
        label: isTamil ? 'சமையல் நடக்கிறது 🍳' : 'Preparing & Cooking 🍳',
        color: '#8B5CF6',
        bgColor: '#F5F3FF',
        borderColor: '#DDD6FE',
        icon: 'flame'
      };
    }
    if (s.includes('accept')) {
      return {
        label: isTamil ? 'உணவகம் ஏற்றுக் கொண்டது 👍' : 'Order Accepted 👍',
        color: '#3B82F6',
        bgColor: '#EFF6FF',
        borderColor: '#BFDBFE',
        icon: 'restaurant'
      };
    }
    if (s.includes('cancel') || s.includes('reject')) {
      return {
        label: isTamil ? 'ரத்து செய்யப்பட்டது ❌' : 'Order Cancelled ❌',
        color: '#EF4444',
        bgColor: '#FEF2F2',
        borderColor: '#FECACA',
        icon: 'close-circle'
      };
    }
    return {
      label: isTamil ? 'ஆர்டர் பதிவானது ⏳' : 'Order Placed ⏳',
      color: '#F59E0B',
      bgColor: '#FFFBEB',
      borderColor: '#FDE68A',
      icon: 'time'
    };
  };

  // Render Diet Type Indicator (Veg / Non-Veg / Egg)
  const renderDietBadge = (dietType) => {
    const d = String(dietType || '').toLowerCase().trim();
    if (d === 'veg' || d === 'vegetarian') {
      return (
        <View style={[styles.dietBox, { borderColor: '#16A34A' }]}>
          <View style={[styles.dietDot, { backgroundColor: '#16A34A' }]} />
        </View>
      );
    }
    if (d === 'non-veg' || d === 'nonveg' || d === 'non_veg') {
      return (
        <View style={[styles.dietBox, { borderColor: '#DC2626' }]}>
          <View style={[styles.dietTriangle, { borderBottomColor: '#DC2626' }]} />
        </View>
      );
    }
    if (d === 'egg') {
      return (
        <View style={[styles.dietBox, { borderColor: '#D97706' }]}>
          <View style={[styles.dietDot, { backgroundColor: '#D97706' }]} />
        </View>
      );
    }
    return null;
  };

  // Render Individual Restaurant Food Item
  const renderRestaurantFoodRow = (food, idx) => {
    const qty = Number(food.qty || 1);
    const price = Number(food.price || 0);
    const itemTotal = qty * price;
    const foodName = food.name || food.itemName || 'Food Item';
    const portion = food.portion || food.variant || '';

    return (
      <View key={idx} style={styles.restaurantFoodRow}>
        <View style={styles.dietBadgeCol}>
          {renderDietBadge(food.dietType)}
        </View>
        <View style={styles.foodInfoCol}>
          <Text style={styles.foodNameTxt} numberOfLines={1}>
            {foodName}
          </Text>
          {portion ? (
            <Text style={styles.foodPortionTxt}>{portion}</Text>
          ) : null}
          <Text style={styles.foodQtyTxt}>
            Qty: {qty} × ₹{price.toLocaleString('en-IN')}
          </Text>
        </View>
        <Text style={styles.foodTotalTxt}>
          ₹{itemTotal.toLocaleString('en-IN')}
        </Text>
      </View>
    );
  };

  // Render Restaurant Order Card
  const renderRestaurantOrderCard = ({ item }) => {
    const restaurantName = 
      item.orderedShops?.[0]?.shopName || 
      item.shopName || 
      item.restaurantName || 
      (isTamil ? 'உணவகம்' : 'Restaurant');
    
    // Extract food items from orderedShops or root items
    const foodItems = (item.orderedShops && item.orderedShops[0]?.items) 
      ? item.orderedShops[0].items 
      : (Array.isArray(item.items) ? item.items : []);

    const statusMeta = getRestaurantStatusMeta(item.status);
    const formattedDate = item.createdAt 
      ? new Date(item.createdAt).toLocaleString('en-IN', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit'
        })
      : '';

    const grandTotal = Number(item.totalAmount || item.total || 0);
    const paymentMethod = item.paymentMethod || 'Cash on Delivery (COD)';
    const paymentStatus = item.paymentStatus || (paymentMethod.includes('Online') ? 'Paid' : 'Pay on Delivery');

    return (
      <View style={styles.restaurantCard}>
        {/* Card Header: Restaurant Identity & Order Tag */}
        <View style={styles.restHeaderRow}>
          <View style={styles.restIdentityCol}>
            <View style={styles.restIconPill}>
              <Icon name="silverware-fork-knife" size={16} color="#DC2626" />
            </View>
            <View style={{ flex: 1, marginLeft: 10 }}>
              <View style={styles.restTagRow}>
                <Text style={styles.restOrderTag}>
                  {isTamil ? 'உணவு ஆர்டர்' : 'RESTAURANT ORDER'}
                </Text>
              </View>
              <Text style={styles.restaurantNameTxt} numberOfLines={1}>
                {restaurantName}
              </Text>
            </View>
          </View>

          {/* Restaurant Status Badge */}
          <View style={[styles.restStatusBadge, { backgroundColor: statusMeta.bgColor, borderColor: statusMeta.borderColor }]}>
            <Text style={[styles.restStatusText, { color: statusMeta.color }]}>
              {statusMeta.label}
            </Text>
          </View>
        </View>

        {/* Order Meta: ID & Date */}
        <View style={styles.orderMetaRow}>
          <Text style={styles.orderIdText}>ID: #{item.orderId || item.id}</Text>
          <Text style={styles.orderDateText}>{formattedDate}</Text>
        </View>

        <View style={styles.cardDivider} />

        {/* Food Items List */}
        <View style={styles.foodItemsContainer}>
          {foodItems.map((food, fIdx) => renderRestaurantFoodRow(food, fIdx))}
        </View>

        {/* Delivery / Chef Special Instruction (if present) */}
        {item.instruction ? (
          <View style={styles.instructionBox}>
            <Ionicons name="chatbubble-ellipses-outline" size={14} color="#64748B" />
            <Text style={styles.instructionText} numberOfLines={2}>
              "{item.instruction}"
            </Text>
          </View>
        ) : null}

        <View style={styles.cardDivider} />

        {/* Payment & Price Summary Row */}
        <View style={styles.paymentSummaryRow}>
          <View>
            <Text style={styles.paymentMethodLabel}>
              {paymentMethod}
            </Text>
            <View style={[styles.paymentStatusPill, { backgroundColor: paymentStatus === 'Paid' ? '#ECFDF5' : '#FFFBEB' }]}>
              <Text style={[styles.paymentStatusTxt, { color: paymentStatus === 'Paid' ? '#059669' : '#D97706' }]}>
                {paymentStatus}
              </Text>
            </View>
          </View>

          <View style={{ alignItems: 'flex-end' }}>
            <Text style={styles.totalAmountLabel}>
              {isTamil ? 'மொத்த தொகை:' : 'Total Bill:'}
            </Text>
            <Text style={styles.restaurantAmountTxt}>
              ₹{grandTotal.toLocaleString('en-IN')}
            </Text>
          </View>
        </View>

        {/* Action Buttons Row: View Receipt & Track Order */}
        <View style={styles.restActionsRow}>
          <TouchableOpacity
            style={styles.viewReceiptBtn}
            onPress={() => setSelectedReceiptOrder(item)}
            activeOpacity={0.8}
          >
            <Icon name="receipt-text-outline" size={16} color={colors.ink} />
            <Text style={styles.viewReceiptBtnTxt}>
              {isTamil ? 'ரசீது' : 'Receipt'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.trackFoodOrderBtn}
            onPress={() => {
              navigation.navigate('TrackOrderScreen', {
                orderId: item.orderId || item.id,
                isRestaurant: true,
                order: item,
                appMode: 'local'
              });
            }}
            activeOpacity={0.85}
          >
            <Text style={styles.trackFoodOrderBtnTxt}>
              {isTamil ? 'ஆர்டரைக் கண்காணிக்க' : 'Track Food Order'}
            </Text>
            <Icon name="arrow-right" size={16} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  // Render Regular Shop Order Card (Existing Flow Maintained 100%)
  const renderShopOrderCard = ({ item }) => {
    return (
      <TouchableOpacity
        style={styles.orderCard}
        onPress={() =>
          navigation.navigate('TrackOrderScreen', {
            orderId: item.orderId,
            appMode: item.appMode,
            order: item
          })
        }
        activeOpacity={0.85}
      >
        <View style={styles.row}>
          <Text style={styles.orderId}>ID: {item.orderId}</Text>
          <StatusBadge status={item.status} />
        </View>

        <Text style={styles.date}>
          Ordered on: {item.createdAt ? new Date(item.createdAt).toLocaleDateString() : ''}
        </Text>

        {item.orderedShops && item.orderedShops.map((shop, shopIdx) => (
          <View key={shopIdx} style={styles.shopSection}>
            <View style={styles.shopHeaderRow}>
              <View style={styles.shopTitle}>
                <Icon name="storefront-outline" size={16} color={colors.brand} />
                <Text style={styles.shopNameTxt}>{shop.shopName}</Text>
              </View>
              <Text style={styles.shopSubtotalTxt}>
                Subtotal: ₹{Number(shop.subTotal || 0).toLocaleString('en-IN')}
              </Text>
            </View>

            {shop.items && shop.items.map((product, prodIdx) => (
              <View key={prodIdx} style={styles.productRow}>
                <Image 
                  source={{ uri: product.img || 'https://via.placeholder.com/60' }} 
                  style={styles.productImage} 
                />
                <View style={styles.productDetails}>
                  <Text style={styles.productName} numberOfLines={1}>
                    {product.itemName || product.name}
                  </Text>
                  {product.itemNo ? (
                    <Text style={styles.itemNoText}>Code: {product.itemNo}</Text>
                  ) : null}
                  <Text style={styles.qtyText}>
                    Qty: {product.qty} × ₹{Number(product.price || 0).toLocaleString('en-IN')}
                  </Text>
                </View>
                
                <Text style={styles.itemTotal}>
                  ₹{Number((product.price || 0) * (product.qty || 1)).toLocaleString('en-IN')}
                </Text>
              </View>
            ))}
          </View>
        ))}

        <View style={styles.divider} />

        <View style={styles.priceRow}>
          <Text style={styles.grandTotalLabel}>Grand Total Amount:</Text>
          <Text style={styles.amount}>
            ₹{Number(item.totalAmount || item.total || 0).toLocaleString('en-IN')}
          </Text>
        </View>

        <View style={styles.trackRow}>
          <Text style={styles.track}>Track order</Text>
          <Icon name="arrow-right" size={16} color={colors.brand} />
        </View>
      </TouchableOpacity>
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['bottom']}>
        <View style={styles.container}>
          <AppHeader
            title={isTamil ? 'என் ஆர்டர்கள்' : 'My Orders'}
            navigation={navigation}
            showBack={true}
          />
          <View style={styles.segmentTabBar}>
            <View style={[styles.segmentTab, activeTab === 'shop' && styles.segmentTabActive]}>
              <Icon
                name="storefront"
                size={16}
                color={activeTab === 'shop' ? '#FFFFFF' : '#64748B'}
              />
              <Text style={[styles.segmentTabText, activeTab === 'shop' && styles.segmentTabTextActive]}>
                {isTamil ? 'கடை ஆர்டர்கள்' : 'Shop Orders'}
              </Text>
            </View>
            <View style={[styles.segmentTab, activeTab === 'restaurant' && styles.segmentTabActiveRest]}>
              <Icon
                name="silverware-fork-knife"
                size={16}
                color={activeTab === 'restaurant' ? '#FFFFFF' : '#64748B'}
              />
              <Text style={[styles.segmentTabText, activeTab === 'restaurant' && styles.segmentTabTextActive]}>
                {isTamil ? 'உணவக ஆர்டர்கள்' : 'Restaurant Orders'}
              </Text>
            </View>
          </View>
          <ScrollView showsVerticalScrollIndicator={false}>
            <OrdersSkeleton count={3} />
          </ScrollView>
        </View>
      </SafeAreaView>
    );
  }

  const currentTabOrders = activeTab === 'restaurant' ? restaurantOrders : shopOrders;

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <View style={styles.container}>
        <AppHeader
          title={isTamil ? 'என் ஆர்டர்கள்' : 'My Orders'}
          navigation={navigation}
          showBack={true}
        />

        {/* TWO SEPARATE ORDER TABS: SHOP ORDERS vs RESTAURANT ORDERS */}
        <View style={styles.segmentTabBar}>
          {/* TAB 1: SHOP ORDERS */}
          <TouchableOpacity
            style={[
              styles.segmentTab,
              activeTab === 'shop' && styles.segmentTabActive
            ]}
            onPress={() => setActiveTab('shop')}
            activeOpacity={0.8}
          >
            <Icon 
              name="storefront" 
              size={18} 
              color={activeTab === 'shop' ? colors.brand : colors.muted} 
            />
            <Text 
              style={[
                styles.segmentTabTxt,
                activeTab === 'shop' && styles.segmentTabTxtActive
              ]}
            >
              {isTamil ? 'கடைகள்' : 'Shop Orders'}
            </Text>
            <View 
              style={[
                styles.tabCountPill,
                activeTab === 'shop' ? styles.tabCountPillActive : styles.tabCountPillInactive
              ]}
            >
              <Text 
                style={[
                  styles.tabCountTxt,
                  activeTab === 'shop' && styles.tabCountTxtActive
                ]}
              >
                {shopOrders.length}
              </Text>
            </View>
          </TouchableOpacity>

          {/* TAB 2: RESTAURANT ORDERS */}
          <TouchableOpacity
            style={[
              styles.segmentTab,
              activeTab === 'restaurant' && styles.segmentTabRestaurantActive
            ]}
            onPress={() => setActiveTab('restaurant')}
            activeOpacity={0.8}
          >
            <Icon 
              name="silverware-fork-knife" 
              size={18} 
              color={activeTab === 'restaurant' ? '#DC2626' : colors.muted} 
            />
            <Text 
              style={[
                styles.segmentTabTxt,
                activeTab === 'restaurant' && styles.segmentTabTxtRestaurantActive
              ]}
            >
              {isTamil ? 'உணவகங்கள்' : 'Restaurant Orders'}
            </Text>
            <View 
              style={[
                styles.tabCountPill,
                activeTab === 'restaurant' ? styles.tabCountPillRestActive : styles.tabCountPillInactive
              ]}
            >
              <Text 
                style={[
                  styles.tabCountTxt,
                  activeTab === 'restaurant' && styles.tabCountTxtRestActive
                ]}
              >
                {restaurantOrders.length}
              </Text>
            </View>
          </TouchableOpacity>
        </View>

        {/* ORDER LISTING VIEW */}
        {!user ? (
          <EmptyState 
            title={isTamil ? 'ஆர்டர்களைக் காண உள்நுழையவும்' : 'Sign In to View Orders'} 
            description={
              isTamil 
                ? 'உங்கள் முந்தைய ஆர்டர்களைப் பார்க்கவும் மற்றும் நேரலை நிலையை கண்காணிக்கவும் உள்நுழையவும்.'
                : 'Sign in with your mobile number to view past orders and live track active deliveries.'
            } 
            action={isTamil ? 'உள்நுழையவும் / பதிவு செய்யவும்' : 'Sign In / Register'} 
            onPress={() => navigation.navigate('Login', { returnRoute: 'OrdersScreen' })} 
          />
        ) : currentTabOrders.length === 0 ? (
          activeTab === 'restaurant' ? (
            <EmptyState 
              title={isTamil ? 'உணவக ஆர்டர்கள் எதுவும் இல்லை' : 'No Restaurant Orders Yet'} 
              description={
                isTamil 
                  ? 'உங்களுக்குப் பிடித்த உணவகங்களிலிருந்து உணவை ஆர்டர் செய்து மகிழுங்கள்.'
                  : 'Orders you place from nearby restaurants will appear here with live preparation and delivery tracking.'
              } 
              action={isTamil ? 'உணவகங்களை உலாவவும்' : 'Explore Restaurants'} 
              onPress={() => navigation.navigate('CustomerHome', { openRestaurant: true })} 
            />
          ) : (
            <EmptyState 
              title={isTamil ? 'கடை ஆர்டர்கள் எதுவும் இல்லை' : `No Shop Orders Yet`} 
              description={
                isTamil 
                  ? 'அருகிலுள்ள கடைகளில் மளிகை, காய்கறிகள் ஆர்டர் செய்யுங்கள்.'
                  : 'Orders you place from local retail stores and supermarkets will appear here.'
              } 
              action={isTamil ? 'ஷாப்பிங் செய்ய' : 'Start Shopping'} 
              onPress={() => navigation.navigate('CustomerHome')} 
            />
          )
        ) : (
          <FlatList
            data={currentTabOrders}
            keyExtractor={item => String(item.orderId || item.id)}
            contentContainerStyle={{ padding: 12, paddingBottom: 32 }}
            showsVerticalScrollIndicator={false}
            renderItem={activeTab === 'restaurant' ? renderRestaurantOrderCard : renderShopOrderCard}
          />
        )}

        {/* RESTAURANT ORDER RECEIPT MODAL */}
        <Modal
          visible={Boolean(selectedReceiptOrder)}
          transparent={true}
          animationType="slide"
          onRequestClose={() => setSelectedReceiptOrder(null)}
        >
          <View style={styles.modalBackdrop}>
            <Pressable 
              style={StyleSheet.absoluteFill} 
              onPress={() => setSelectedReceiptOrder(null)} 
            />
            <View style={styles.receiptSheetContainer}>
              {/* Sheet Header */}
              <View style={styles.receiptHeader}>
                <View style={styles.receiptHeaderTopRow}>
                  <View style={styles.receiptRestBadge}>
                    <Icon name="silverware-fork-knife" size={16} color="#DC2626" />
                    <Text style={styles.receiptRestBadgeTxt}>
                      {isTamil ? 'உணவக ரசீது' : 'Restaurant Food Receipt'}
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => setSelectedReceiptOrder(null)}
                    style={styles.closeReceiptBtn}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  >
                    <Ionicons name="close" size={20} color={colors.ink} />
                  </TouchableOpacity>
                </View>

                {selectedReceiptOrder && (
                  <View style={{ marginTop: 8 }}>
                    <Text style={styles.receiptRestName}>
                      {selectedReceiptOrder.orderedShops?.[0]?.shopName || 
                       selectedReceiptOrder.shopName || 
                       'Restaurant'}
                    </Text>
                    <Text style={styles.receiptOrderId}>
                      Order ID: #{selectedReceiptOrder.orderId || selectedReceiptOrder.id}
                    </Text>
                  </View>
                )}
              </View>

              {/* Scrollable Receipt Body */}
              {selectedReceiptOrder && (
                <ScrollView 
                  style={styles.receiptScroll}
                  showsVerticalScrollIndicator={false}
                >
                  {/* Items Ordered List */}
                  <Text style={styles.receiptSectionHeader}>
                    {isTamil ? 'ஆர்டர் செய்யப்பட்ட உணவுகள்' : 'Food Items Ordered'}
                  </Text>
                  
                  {((selectedReceiptOrder.orderedShops?.[0]?.items) || 
                    (Array.isArray(selectedReceiptOrder.items) ? selectedReceiptOrder.items : [])).map((item, idx) => (
                    <View key={idx} style={styles.receiptItemRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.receiptItemName}>{item.name || item.itemName}</Text>
                        <Text style={styles.receiptItemQty}>
                          {item.qty} × ₹{Number(item.price || 0).toLocaleString('en-IN')}
                        </Text>
                      </View>
                      <Text style={styles.receiptItemTotal}>
                        ₹{(Number(item.qty || 1) * Number(item.price || 0)).toLocaleString('en-IN')}
                      </Text>
                    </View>
                  ))}

                  <View style={styles.receiptDivider} />

                  {/* Delivery Address */}
                  <Text style={styles.receiptSectionHeader}>
                    {isTamil ? 'டெலிவரி முகவரி' : 'Delivery Address'}
                  </Text>
                  <Text style={styles.receiptAddressTxt}>
                    {selectedReceiptOrder.deliveryAddress || 'Standard Delivery Address'}
                  </Text>
                  {selectedReceiptOrder.customerPhone ? (
                    <Text style={styles.receiptPhoneTxt}>
                      Phone: {selectedReceiptOrder.customerPhone}
                    </Text>
                  ) : null}

                  <View style={styles.receiptDivider} />

                  {/* Bill Breakdown */}
                  <View style={styles.billRow}>
                    <Text style={styles.billLabel}>Item Total</Text>
                    <Text style={styles.billValue}>
                      ₹{Number(selectedReceiptOrder.totalAmount || selectedReceiptOrder.total || 0).toLocaleString('en-IN')}
                    </Text>
                  </View>
                  <View style={styles.billRow}>
                    <Text style={styles.billLabel}>Delivery Fee</Text>
                    <Text style={[styles.billValue, { color: '#059669' }]}>FREE</Text>
                  </View>
                  <View style={[styles.billRow, { marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderColor: '#E2E8F0' }]}>
                    <Text style={styles.billTotalLabel}>Grand Total</Text>
                    <Text style={styles.billTotalValue}>
                      ₹{Number(selectedReceiptOrder.totalAmount || selectedReceiptOrder.total || 0).toLocaleString('en-IN')}
                    </Text>
                  </View>

                  {/* Track CTA */}
                  <TouchableOpacity
                    style={styles.receiptTrackCta}
                    onPress={() => {
                      const ord = selectedReceiptOrder;
                      setSelectedReceiptOrder(null);
                      navigation.navigate('TrackOrderScreen', {
                        orderId: ord.orderId || ord.id,
                        isRestaurant: true,
                        order: ord,
                        appMode: 'local'
                      });
                    }}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.receiptTrackCtaTxt}>
                      {isTamil ? 'நேரலை கண்காணிக்க ➔' : 'Track Live Order ➔'}
                    </Text>
                  </TouchableOpacity>
                </ScrollView>
              )}
            </View>
          </View>
        </Modal>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.dark },
  container: { flex: 1, backgroundColor: colors.canvas },
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.canvas },

  /* Segment Tab Bar */
  segmentTabBar: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  segmentTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderRadius: radius.pill,
    backgroundColor: '#F1F5F9',
    gap: 6,
    borderWidth: 1.2,
    borderColor: 'transparent',
  },
  segmentTabActive: {
    backgroundColor: '#FEF3C7',
    borderColor: '#F59E0B',
  },
  segmentTabRestaurantActive: {
    backgroundColor: '#FEE2E2',
    borderColor: '#EF4444',
  },
  segmentTabTxt: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#64748B',
  },
  segmentTabTxtActive: {
    color: '#92400E',
  },
  segmentTabTxtRestaurantActive: {
    color: '#991B1B',
  },
  tabCountPill: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: radius.pill,
    minWidth: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabCountPillInactive: {
    backgroundColor: '#E2E8F0',
  },
  tabCountPillActive: {
    backgroundColor: '#F59E0B',
  },
  tabCountPillRestActive: {
    backgroundColor: '#EF4444',
  },
  tabCountTxt: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#64748B',
  },
  tabCountTxtActive: {
    color: '#FFFFFF',
  },
  tabCountTxtRestActive: {
    color: '#FFFFFF',
  },

  /* Restaurant Order Card */
  restaurantCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1.2,
    borderColor: '#FECACA',
    ...shadow.card,
  },
  restHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  restIdentityCol: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8,
  },
  restIconPill: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  restTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  restOrderTag: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#DC2626',
    letterSpacing: 0.5,
  },
  restaurantNameTxt: {
    fontSize: 15,
    fontWeight: '800',
    color: '#111827',
    marginTop: 1,
  },
  restStatusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  restStatusText: {
    fontSize: 10.5,
    fontWeight: '800',
  },
  orderMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
  },
  orderIdText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#64748B',
  },
  orderDateText: {
    fontSize: 11,
    color: '#94A3B8',
  },
  cardDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#F1F5F9',
    marginVertical: 10,
  },
  foodItemsContainer: {
    gap: 6,
  },
  restaurantFoodRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 3,
  },
  dietBadgeCol: {
    marginRight: 8,
    width: 14,
    alignItems: 'center',
  },
  dietBox: {
    width: 13,
    height: 13,
    borderWidth: 1.2,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 2,
  },
  dietDot: {
    width: 5.5,
    height: 5.5,
    borderRadius: 3,
  },
  dietTriangle: {
    width: 0,
    height: 0,
    borderLeftWidth: 3.5,
    borderRightWidth: 3.5,
    borderBottomWidth: 6,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  foodInfoCol: {
    flex: 1,
  },
  foodNameTxt: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#1E293B',
  },
  foodPortionTxt: {
    fontSize: 11,
    color: '#64748B',
  },
  foodQtyTxt: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 1,
  },
  foodTotalTxt: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0F172A',
    marginLeft: 8,
  },
  instructionBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F8FAFC',
    padding: 8,
    borderRadius: radius.sm,
    marginTop: 6,
  },
  instructionText: {
    fontSize: 11.5,
    color: '#475569',
    fontStyle: 'italic',
    flex: 1,
  },
  paymentSummaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  paymentMethodLabel: {
    fontSize: 11.5,
    color: '#64748B',
    fontWeight: '600',
  },
  paymentStatusPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 4,
    marginTop: 3,
  },
  paymentStatusTxt: {
    fontSize: 10,
    fontWeight: '700',
  },
  totalAmountLabel: {
    fontSize: 11,
    color: '#64748B',
  },
  restaurantAmountTxt: {
    fontSize: 18,
    fontWeight: '900',
    color: '#DC2626',
  },
  restActionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  viewReceiptBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: radius.md,
  },
  viewReceiptBtnTxt: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  trackFoodOrderBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#DC2626',
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: radius.md,
  },
  trackFoodOrderBtnTxt: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },

  /* Regular Shop Order Card (Preserved) */
  orderCard: { 
    backgroundColor: colors.surface, 
    padding: spacing.lg, 
    borderRadius: radius.lg, 
    marginBottom: spacing.md, 
    ...shadow.card 
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  orderId: { ...type.cardTitle, color: colors.ink },
  date: { color: colors.muted, marginTop: 5, ...type.caption },
  shopSection: { 
    backgroundColor: colors.canvas, 
    borderRadius: radius.md, 
    padding: spacing.md, 
    marginTop: spacing.md, 
    borderWidth: 1, 
    borderColor: colors.border 
  },
  shopHeaderRow: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    alignItems: 'center', 
    borderBottomWidth: 1, 
    borderColor: colors.border,
    paddingBottom: 8, 
    marginBottom: 8 
  },
  shopTitle: { flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 6 }, 
  shopNameTxt: { ...type.label, color: colors.ink, marginLeft: 6, flex: 1 }, 
  shopSubtotalTxt: { 
    ...type.label, 
    color: colors.brand, 
    backgroundColor: colors.brandSoft, 
    paddingHorizontal: 8, 
    paddingVertical: 4, 
    borderRadius: radius.pill 
  },
  productRow: { flexDirection: 'row', alignItems: 'center', marginVertical: 6 },
  productImage: { width: 55, height: 55, borderRadius: radius.sm, backgroundColor: '#fff', borderWidth: 1, borderColor: colors.border },
  productDetails: { flex: 1, marginLeft: 12, justifyContent: 'center' },
  productName: { ...type.label, color: colors.ink }, 
  itemNoText: { ...type.caption, color: colors.subtle, marginTop: 1 }, 
  qtyText: { ...type.caption, color: colors.muted, marginTop: 2 }, 
  itemTotal: { ...type.label, color: colors.ink, marginLeft: 10 }, 
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginVertical: 12 },
  priceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  grandTotalLabel: { ...type.cardTitle, color: colors.ink }, 
  amount: { ...type.title, color: colors.brand }, 
  trackRow: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', marginTop: 12 }, 
  track: { color: colors.brand, fontWeight: '600', fontSize: 12, marginRight: 4 },

  /* Modal Receipt Sheet */
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'flex-end',
  },
  receiptSheetContainer: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '80%',
    padding: 16,
  },
  receiptHeader: {
    borderBottomWidth: 1,
    borderColor: '#E2E8F0',
    paddingBottom: 12,
  },
  receiptHeaderTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  receiptRestBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.pill,
  },
  receiptRestBadgeTxt: {
    fontSize: 11,
    fontWeight: '800',
    color: '#DC2626',
  },
  closeReceiptBtn: {
    padding: 4,
  },
  receiptRestName: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0F172A',
  },
  receiptOrderId: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  receiptScroll: {
    paddingTop: 12,
  },
  receiptSectionHeader: {
    fontSize: 12,
    fontWeight: '800',
    color: '#64748B',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  receiptItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
  },
  receiptItemName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1E293B',
  },
  receiptItemQty: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 1,
  },
  receiptItemTotal: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  receiptDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginVertical: 12,
  },
  receiptAddressTxt: {
    fontSize: 13,
    color: '#334155',
    lineHeight: 18,
  },
  receiptPhoneTxt: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 3,
  },
  billRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 3,
  },
  billLabel: {
    fontSize: 13,
    color: '#64748B',
  },
  billValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  billTotalLabel: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  billTotalValue: {
    fontSize: 17,
    fontWeight: '900',
    color: '#DC2626',
  },
  receiptTrackCta: {
    backgroundColor: '#DC2626',
    borderRadius: radius.md,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
    marginBottom: 16,
  },
  receiptTrackCtaTxt: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
