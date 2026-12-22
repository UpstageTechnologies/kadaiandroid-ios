
import React, {
  useEffect,
  useState,
  useContext,
} from 'react';

import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  SafeAreaView,
  StatusBar,
  Alert,
  BackHandler,
  Keyboard,
  ActivityIndicator,
  Linking,
} from 'react-native';
import { KeyboardAwareScrollView } from '../../components/ui';

import Icon from 'react-native-vector-icons/Ionicons';

import {
  getAuth,
  signInWithCredential,
  PhoneAuthProvider,
} from '@react-native-firebase/auth';

import {
  getMessaging,
  requestPermission,
  getToken,
} from '@react-native-firebase/messaging';

import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
} from '@react-native-firebase/firestore';

import {
  colors,
  spacing,
  type,
  radius,
} from '../../theme/tokens';

import {
  getConfirmation,
  clearConfirmation,
} from './phoneSession';

import AuthHeader from '../../components/layout/AuthHeader';
import { AuthContext } from '../../context/AuthContext';
import Toast from 'react-native-toast-message';
import {
  detectUserLocation,
  getCachedLocation,
  isValidConfirmedLocation,
  migrateGuestAddressesToUser,
  saveInitialUserLocation,
} from '../../services/locationService';
import { DeliveryLocationFlowModal } from '../../components/liquidGlass/AddressManagementModals';

const GREEN = '#0B9D50';
const GREEN_LIGHT = '#ECF9F1';
const GREEN_SOFT = '#DCF6E6';
const DARK = '#0F172A';
const MUTED = '#64748B';
const BORDER = '#E2E8F0';
const WHITE = '#FFFFFF';

export default function RegisterOtpScreen({
  navigation,
  route,
}) {
  const {
    phone,
    mode = 'register',
    pendingAction,
    returnRoute,
    returnParams,
  } = route.params || {};

  const {
    setRegistrationInProgress,
  } = useContext(AuthContext);

  const confirmation = getConfirmation();

  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [seconds, setSeconds] = useState(30);
  const [newUserSetup, setNewUserSetup] = useState(null);
  // newUserSetup: { status: 'locating' | 'resolving' | 'error', errorCode?: string, errorMessage?: string, uid: string, phoneNumber: string }
  const [manualLocationOpen, setManualLocationOpen] = useState(false);

  useEffect(() => {
    const backHandler =
      BackHandler.addEventListener(
        'hardwareBackPress',
        handleBack
      );

    return () => backHandler.remove();
  }, [code, seconds]);

  useEffect(() => {
    let t = null;

    if (seconds > 0) {
      t = setTimeout(
        () => setSeconds(seconds - 1),
        1000
      );
    }

    return () => clearTimeout(t);
  }, [seconds]);

  const handleBack = () => {
    if (code.trim() || seconds < 30) {
      Alert.alert(
        mode === 'login'
          ? 'Leave login?'
          : 'Leave registration?',
        'Your verification will be cancelled if you leave.',
        [
          {
            text: 'Continue',
            style: 'cancel',
          },
          {
            text: 'Leave',
            style: 'destructive',
            onPress: () => navigation.popToTop(),
          },
        ]
      );

      return true;
    }

    return false;
  };

  if (!confirmation) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar
          barStyle="dark-content"
          backgroundColor={GREEN_LIGHT}
        />

        <AuthHeader
          onBack={() => navigation.goBack()}
          showSkip={false}
        />

        <View style={styles.errorContainer}>
          <View style={styles.errorIcon}>
            <Icon
              name="alert-circle-outline"
              size={36}
              color="#DC2626"
            />
          </View>

          <Text style={styles.errorTitle}>
            Verification session expired
          </Text>

          <Text style={styles.errorText}>
            Invalid session. Please go back and request
            a new code.
          </Text>

          <TouchableOpacity
            style={styles.errorButton}
            onPress={() => navigation.goBack()}
            activeOpacity={0.85}
          >
            <Text style={styles.errorButtonText}>
              Go Back
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const handleVerify = async () => {
    if (loading) return;

    const otp = code.trim();

    if (otp.length !== 6) {
      Alert.alert(
        'Invalid code',
        'Enter the 6-digit code.'
      );
      return;
    }

    const currentConfirmation = getConfirmation();

    if (!currentConfirmation) {
      Alert.alert(
        'Session expired',
        'Please go back and request a new OTP.'
      );
      return;
    }

    const verificationId =
      currentConfirmation?.verificationId;

    if (!verificationId) {
      console.log(
        'OTP CONFIRMATION OBJECT:',
        currentConfirmation
      );

      Alert.alert(
        'Verification failed',
        'OTP session is invalid. Please request a new code.'
      );

      return;
    }

    setLoading(true);

    try {
      const authInstance = getAuth();

      const credential =
        PhoneAuthProvider.credential(
          verificationId,
          otp
        );

      await signInWithCredential(
        authInstance,
        credential
      );

      clearConfirmation();

      const currentUser =
        authInstance.currentUser;

      if (!currentUser?.uid) {
        throw new Error(
          'Unable to get authenticated user.'
        );
      }

      const uid = currentUser.uid;
      const db = getFirestore();

      /*
       * Process pending intent (e.g. Add to Cart) immediately upon user authentication
       */
      if (pendingAction?.type === 'ADD_TO_CART' && pendingAction?.product) {
        try {
          const prod = pendingAction.product;
          const qty = pendingAction.quantity || 1;
          const cartRef = doc(db, 'customers', uid, 'cart', 'mainCart');
          const cartSnap = await getDoc(cartRef);
          const currentItems = cartSnap.exists() ? (cartSnap.data()?.items || {}) : {};
          const cartKey = prod.cartKey || prod.id;
          const updatedItems = {
            ...currentItems,
            [cartKey]: {
              id: prod.id,
              cartKey,
              name: prod.name || prod.itemName,
              price: Number(prod.price || prod.salesPrice || 0),
              img: prod.img || prod.imageUrl || prod.image || null,
              shopId: prod.shopId,
              shopName: prod.shopName,
              isRestaurant: Boolean(prod.isRestaurant),
              marketType: prod.marketType || 'local',
              dietType: prod.dietType || null,
              category: prod.category || 'Item',
              size: prod.size || null,
              unitType: prod.unitType || null,
              variant: prod.variant || null,
              selectedVariant: prod.selectedVariant || null,
              qty: (currentItems[cartKey]?.qty || 0) + qty,
            },
          };
          await setDoc(cartRef, {
            items: updatedItems,
            updatedAt: new Date().toISOString(),
          });
          Toast.show({
            type: 'success',
            text1: 'Added to Cart',
            text2: `${prod.name || 'Item'} added to your cart.`,
          });
        } catch (err) {
          console.log('Pending cart add note:', err);
        }
      }

      /*
       * Check if customer profile already exists in Firestore under their UID
       */
      const messagingInstance = getMessaging();
      const customerRef = doc(db, 'customers', uid);

      let customerExistsInDb = false;
      let hasAddress = false;

      try {
        const customerSnap = await getDoc(customerRef);
        if (customerSnap.exists()) {
          customerExistsInDb = true;
          const customer = customerSnap.data();
          hasAddress = !!(
            customer?.address &&
            customer?.address?.lat != null &&
            customer?.address?.lon != null
          );
        }
      } catch (e) {
        console.log('CUSTOMER PROFILE CHECK ERROR:', e?.message);
      }

      // Safely migrate any guest saved/confirmed addresses to Firestore without duplicates
      const migrated = await migrateGuestAddressesToUser(uid);
      if (!hasAddress && migrated?.activeAddress && isValidConfirmedLocation(migrated.activeAddress)) {
        hasAddress = true;
      }

      const isExistingCustomer = mode === 'login' || customerExistsInDb;

      /*
       * EXISTING USER LOGIN
       */
      if (isExistingCustomer) {
        /*
         * Save FCM token
         */
        try {
          await requestPermission(
            messagingInstance
          );

          const token = await getToken(
            messagingInstance
          );

          await setDoc(
            customerRef,
            {
              fcmToken: token,
              updatedAt: new Date().toISOString(),
            },
            {
              merge: true,
            }
          );
        } catch (e) {
          console.log(
            'FCM setup skipped:',
            e?.message
          );
        }

        await setRegistrationInProgress(false);

        /*
         * Existing customer (even if they haven't confirmed a location yet, home handles discovery/location)
         * -> Return directly to exact intended route with params, or CustomerHome
         */
        if (!hasAddress) {
          const guestConfirmedLoc = await getCachedLocation();
          if (guestConfirmedLoc && isValidConfirmedLocation(guestConfirmedLoc)) {
            await saveInitialUserLocation(uid, {
              ...guestConfirmedLoc,
              receiverPhone: phone || currentUser.phoneNumber || '',
            });
          }
        }

        if (returnRoute && returnRoute !== 'CustomerHome') {
          navigation.reset({
            index: 1,
            routes: [
              { name: 'CustomerHome' },
              { name: returnRoute, params: returnParams },
            ],
          });
          return;
        }

        navigation.reset({
          index: 0,
          routes: [
            {
              name: 'CustomerHome',
            },
          ],
        });

        return;
      }

      /*
       * NEW USER LOGIN:
       * Create base profile record, fetch live GPS + reverse-geocode immediately,
       * save as initial/default location, and go directly to Customer Home Dashboard.
       */
      let fcmToken = '';
      try {
        await requestPermission(messagingInstance);
        fcmToken = await getToken(messagingInstance);
      } catch (e) {
        console.log('FCM setup skipped:', e?.message);
      }

      const nowIso = new Date().toISOString();
      await setDoc(
        customerRef,
        {
          uid,
          mobile: phone || currentUser.phoneNumber || '',
          fcmToken: fcmToken || '',
          createdAt: nowIso,
          updatedAt: nowIso,
        },
        { merge: true }
      );
      await setRegistrationInProgress(false);

      await runNewUserGpsFlow(uid, phone || currentUser.phoneNumber || '');
      return;
    } catch (e) {
      console.log(
        'OTP verification error:',
        e
      );

      Alert.alert(
        'Verification failed',
        e?.message ||
          'The verification code is incorrect or expired.'
      );

      setCode('');
    } finally {
      setLoading(false);
    }
  };

  const navigateToDashboardAfterSetup = () => {
    if (returnRoute && returnRoute !== 'CustomerHome') {
      navigation.reset({
        index: 1,
        routes: [
          { name: 'CustomerHome' },
          { name: returnRoute, params: returnParams },
        ],
      });
      return;
    }

    navigation.reset({
      index: 0,
      routes: [{ name: 'CustomerHome' }],
    });
  };

  const runNewUserGpsFlow = async (uid, phoneNumber) => {
    setNewUserSetup({
      status: 'locating',
      errorCode: null,
      errorMessage: '',
      uid,
      phoneNumber,
    });

    const gpsResult = await detectUserLocation(stage => {
      setNewUserSetup(prev =>
        prev
          ? {
              ...prev,
              status: stage === 'resolving' ? 'resolving' : 'locating',
            }
          : prev
      );
    });

    if (gpsResult?.success && gpsResult?.location) {
      await saveInitialUserLocation(uid, {
        ...gpsResult.location,
        receiverPhone: phoneNumber || '',
        isDefault: true,
        locationSource: 'gps',
      });
      setNewUserSetup(null);
      navigateToDashboardAfterSetup();
      return;
    }

    setNewUserSetup({
      status: 'error',
      errorCode: gpsResult?.errorCode || 'UNAVAILABLE',
      errorMessage:
        gpsResult?.errorMessage ||
        'Unable to detect your GPS location. Retry or choose your delivery location manually.',
      uid,
      phoneNumber,
    });
  };

  const handleManualLocationConfirmed = async loc => {
    if (!loc || !newUserSetup?.uid) return;
    setManualLocationOpen(false);
    await saveInitialUserLocation(newUserSetup.uid, {
      ...loc,
      receiverPhone: loc.receiverPhone || newUserSetup.phoneNumber || '',
      isDefault: true,
    });
    setNewUserSetup(null);
    navigateToDashboardAfterSetup();
  };

  const handleResend = async () => {
    if (seconds > 0) return;

    try {
      navigation.pop();
    } catch (e) {
      Alert.alert(
        'Unable to resend',
        'Please try again.'
      );
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar
        barStyle="dark-content"
        backgroundColor={GREEN_LIGHT}
      />

      <AuthHeader
        onBack={handleBack}
        showSkip={false}
      />

      <KeyboardAwareScrollView
        style={styles.keyboardContainer}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
          <View style={styles.content}>
            <View style={styles.brandContainer}>
              <View style={styles.brandIcon}>
                <Icon
                  name="bag-handle"
                  size={27}
                  color={WHITE}
                />
              </View>

              <Text style={styles.logo}>
                Kadai
                <Text style={styles.logoAccent}>
                  App
                </Text>
              </Text>
            </View>

            <View style={styles.heroIconContainer}>
              <View style={styles.heroOuterCircle}>
                <View style={styles.heroInnerCircle}>
                  <Icon
                    name="shield-checkmark"
                    size={49}
                    color={GREEN}
                  />
                </View>
              </View>

              <View style={styles.verifiedBadge}>
                <Icon
                  name="checkmark"
                  size={15}
                  color={WHITE}
                />
              </View>
            </View>

            <Text style={styles.eyebrow}>
              SECURE VERIFICATION
            </Text>

            <Text style={styles.heading}>
              Verify your number
            </Text>

            <Text style={styles.sub}>
              We've sent a 6-digit verification code to
              your mobile number.
            </Text>

            <View style={styles.phoneCard}>
              <View style={styles.phoneIcon}>
                <Icon
                  name="phone-portrait-outline"
                  size={21}
                  color={GREEN}
                />
              </View>

              <View style={styles.phoneDetails}>
                <Text style={styles.phoneLabel}>
                  Verification sent to
                </Text>

                <Text style={styles.phoneNumber}>
                  {phone ? maskPhone(phone) : ''}
                </Text>
              </View>

              <Icon
                name="checkmark-circle"
                size={23}
                color={GREEN}
              />
            </View>

            <View style={styles.inputSection}>
              <Text style={styles.inputLabel}>
                ENTER VERIFICATION CODE
              </Text>

              <View style={styles.otpCard}>
                <View style={styles.otpIcon}>
                  <Icon
                    name="keypad-outline"
                    size={23}
                    color={GREEN}
                  />
                </View>

                <TextInput
                  style={styles.otpInput}
                  keyboardType="number-pad"
                  value={code}
                  onChangeText={setCode}
                  maxLength={6}
                  placeholder="000000"
                  placeholderTextColor="#A8B5AE"
                  returnKeyType="done"
                  onSubmitEditing={() => {
                    Keyboard.dismiss();
                    if (!loading && code.trim().length === 6) {
                      handleVerify();
                    }
                  }}
                  editable={!loading}
                  autoFocus
                  accessibilityLabel="6-digit verification code"
                />

                {code.length > 0 && (
                  <View style={styles.codeCount}>
                    <Text style={styles.codeCountText}>
                      {code.length}/6
                    </Text>
                  </View>
                )}
              </View>

              <Text style={styles.inputHint}>
                Enter the 6-digit code to continue
              </Text>
            </View>

            <View style={styles.securityNote}>
              <Icon
                name="lock-closed"
                size={17}
                color={GREEN}
              />

              <Text style={styles.securityText}>
                Your verification is secure and protected.
              </Text>
            </View>
          </View>

          <View style={styles.footer}>
            <TouchableOpacity
              style={[
                styles.cta,
                loading && styles.ctaDisabled,
              ]}
              onPress={handleVerify}
              disabled={loading}
              activeOpacity={0.85}
              accessibilityLabel="Verify and continue"
            >
              {loading ? (
                <>
                  <Text style={styles.ctaTxt}>
                    Verifying...
                  </Text>

                  <Icon
                    name="hourglass-outline"
                    size={20}
                    color={WHITE}
                  />
                </>
              ) : (
                <>
                  <Text style={styles.ctaTxt}>
                    Verify & Continue
                  </Text>

                  <Icon
                    name="arrow-forward"
                    size={21}
                    color={WHITE}
                  />
                </>
              )}
            </TouchableOpacity>

            <View style={styles.resendCard}>
              <View style={styles.resendIcon}>
                <Icon
                  name="mail-outline"
                  size={20}
                  color={GREEN}
                />
              </View>

              <View style={styles.resendContent}>
                <Text style={styles.small}>
                  Didn't receive the code?
                </Text>

                <TouchableOpacity
                  onPress={handleResend}
                  disabled={seconds > 0}
                  accessibilityLabel="Resend code"
                  activeOpacity={0.7}
                >
                  <Text
                    style={[
                      styles.resend,
                      seconds > 0 &&
                        styles.resendDisabled,
                    ]}
                  >
                    {seconds > 0
                      ? `Resend in 00:${String(
                          seconds
                        ).padStart(2, '0')}`
                      : 'Resend OTP'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.footerTrust}>
              <Icon
                name="shield-checkmark-outline"
                size={15}
                color="#94A3B8"
              />

              <Text style={styles.footerTrustText}>
                Secure login powered by KadaiApp
              </Text>
            </View>
          </View>
        </KeyboardAwareScrollView>

      {newUserSetup && (
        <View style={styles.gpsOverlay}>
          <View style={styles.gpsCard}>
            <View style={styles.gpsIconCircle}>
              {newUserSetup.status === 'error' ? (
                <Icon name="location-outline" size={34} color="#DC2626" />
              ) : (
                <ActivityIndicator size="large" color={GREEN} />
              )}
            </View>

            <Text style={styles.gpsTitle}>
              {newUserSetup.status === 'resolving'
                ? 'Resolving your address...'
                : newUserSetup.status === 'error'
                ? 'Location Required'
                : 'Detecting your GPS location...'}
            </Text>

            <Text style={styles.gpsSubtitle}>
              {newUserSetup.status === 'error'
                ? newUserSetup.errorMessage
                : 'Setting your delivery location so we can load nearby stores and products right away.'}
            </Text>

            {newUserSetup.status === 'error' && (
              <View style={styles.gpsActions}>
                <TouchableOpacity
                  style={styles.gpsPrimaryBtn}
                  onPress={() => runNewUserGpsFlow(newUserSetup.uid, newUserSetup.phoneNumber)}
                  activeOpacity={0.85}
                >
                  <Icon name="refresh" size={18} color={WHITE} />
                  <Text style={styles.gpsPrimaryBtnText}>Retry GPS Location</Text>
                </TouchableOpacity>

                {newUserSetup.errorCode === 'PERMISSION_DENIED' && (
                  <TouchableOpacity
                    style={styles.gpsSecondaryBtn}
                    onPress={() => Linking.openSettings().catch(() => {})}
                    activeOpacity={0.85}
                  >
                    <Icon name="settings-outline" size={17} color={GREEN} />
                    <Text style={styles.gpsSecondaryBtnText}>Open App Settings</Text>
                  </TouchableOpacity>
                )}

                <TouchableOpacity
                  style={styles.gpsSecondaryBtn}
                  onPress={() => setManualLocationOpen(true)}
                  activeOpacity={0.85}
                >
                  <Icon name="map-outline" size={17} color={GREEN} />
                  <Text style={styles.gpsSecondaryBtnText}>Choose Location Manually</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      )}

      <DeliveryLocationFlowModal
        visible={manualLocationOpen}
        onClose={() => setManualLocationOpen(false)}
        initialStep="select"
        activeLocation={null}
        onSelectLocation={handleManualLocationConfirmed}
        userId={newUserSetup?.uid}
        isDarkMode={false}
        isMandatory={true}
      />
    </SafeAreaView>
  );
}

function maskPhone(p) {
  return p
    .replace(/./g, '•')
    .replace(
      /•{5}$/,
      (m) => p.slice(-5)
    );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: GREEN_LIGHT,
  },

  keyboardContainer: {
    flex: 1,
  },

  scrollContent: {
    flexGrow: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 22,
  },

  content: {
    flexGrow: 1,
    alignItems: 'center',
  },

  brandContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 22,
  },

  brandIcon: {
    width: 43,
    height: 43,
    borderRadius: 14,
    backgroundColor: GREEN,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },

  logo: {
    fontSize: 27,
    fontWeight: '900',
    color: DARK,
    letterSpacing: -0.8,
  },

  logoAccent: {
    color: GREEN,
  },

  heroIconContainer: {
    width: 112,
    height: 112,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 15,
  },

  heroOuterCircle: {
    width: 108,
    height: 108,
    borderRadius: 54,
    backgroundColor: '#D7F3E2',
    alignItems: 'center',
    justifyContent: 'center',
  },

  heroInnerCircle: {
    width: 82,
    height: 82,
    borderRadius: 41,
    backgroundColor: WHITE,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#C8EED7',
  },

  verifiedBadge: {
    position: 'absolute',
    right: 0,
    bottom: 3,
    width: 29,
    height: 29,
    borderRadius: 15,
    backgroundColor: GREEN,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: GREEN_LIGHT,
  },

  eyebrow: {
    fontSize: 10,
    fontWeight: '800',
    color: GREEN,
    letterSpacing: 2,
    marginBottom: 9,
  },

  heading: {
    fontSize: 27,
    lineHeight: 34,
    fontWeight: '800',
    color: DARK,
    textAlign: 'center',
    letterSpacing: -0.7,
    marginBottom: 10,
  },

  sub: {
    fontSize: 14,
    lineHeight: 22,
    color: MUTED,
    textAlign: 'center',
    paddingHorizontal: 12,
    marginBottom: 22,
  },

  phoneCard: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: WHITE,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: '#DDEFE3',
    paddingHorizontal: 15,
    paddingVertical: 13,
    marginBottom: 25,
  },

  phoneIcon: {
    width: 43,
    height: 43,
    borderRadius: 13,
    backgroundColor: GREEN_SOFT,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },

  phoneDetails: {
    flex: 1,
  },

  phoneLabel: {
    fontSize: 11,
    color: MUTED,
    marginBottom: 4,
    fontWeight: '500',
  },

  phoneNumber: {
    fontSize: 15,
    color: DARK,
    fontWeight: '700',
    letterSpacing: 0.3,
  },

  inputSection: {
    width: '100%',
    marginBottom: 20,
  },

  inputLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#475569',
    letterSpacing: 1.4,
    marginBottom: 11,
    textAlign: 'center',
  },

  otpCard: {
    width: '100%',
    minHeight: 76,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: WHITE,
    borderRadius: 19,
    borderWidth: 1.5,
    borderColor: '#B8E7CA',
    paddingHorizontal: 14,
    shadowColor: '#0B9D50',
    shadowOffset: {
      width: 0,
      height: 5,
    },
    shadowOpacity: 0.07,
    shadowRadius: 12,
    elevation: 2,
  },

  otpIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: GREEN_LIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },

  otpInput: {
    flex: 1,
    minWidth: 0,
    height: 65,
    paddingHorizontal: 2,
    paddingVertical: 0,
    textAlign: 'center',
    fontSize: 27,
    fontWeight: '800',
    letterSpacing: 5,
    color: DARK,
    includeFontPadding: false,
  },

  codeCount: {
    backgroundColor: GREEN_LIGHT,
    borderRadius: 9,
    paddingHorizontal: 7,
    paddingVertical: 5,
    marginLeft: 4,
  },

  codeCountText: {
    color: GREEN,
    fontSize: 10,
    fontWeight: '800',
  },

  inputHint: {
    fontSize: 12,
    color: '#829187',
    textAlign: 'center',
    marginTop: 10,
  },

  securityNote: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E1F6E9',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginBottom: 18,
  },

  securityText: {
    fontSize: 11,
    color: '#367451',
    fontWeight: '600',
    marginLeft: 8,
    flexShrink: 1,
  },

  footer: {
    width: '100%',
    marginTop: 10,
  },

  cta: {
    width: '100%',
    minHeight: 58,
    backgroundColor: GREEN,
    borderRadius: 17,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    shadowColor: GREEN,
    shadowOffset: {
      width: 0,
      height: 6,
    },
    shadowOpacity: 0.19,
    shadowRadius: 10,
    elevation: 4,
  },

  ctaDisabled: {
    opacity: 0.65,
  },

  ctaTxt: {
    color: WHITE,
    fontWeight: '800',
    fontSize: 16,
    marginRight: 10,
  },

  resendCard: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: WHITE,
    borderWidth: 1,
    borderColor: '#E1EEE5',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },

  resendIcon: {
    width: 39,
    height: 39,
    borderRadius: 12,
    backgroundColor: GREEN_LIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },

  resendContent: {
    flex: 1,
  },

  small: {
    fontSize: 12,
    color: MUTED,
    marginBottom: 4,
  },

  resend: {
    fontSize: 13,
    color: GREEN,
    fontWeight: '800',
  },

  resendDisabled: {
    color: '#829187',
  },

  footerTrust: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 17,
  },

  footerTrustText: {
    fontSize: 10,
    color: '#94A3B8',
    marginLeft: 6,
    fontWeight: '500',
  },

  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 28,
  },

  errorIcon: {
    width: 78,
    height: 78,
    borderRadius: 25,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 22,
  },

  errorTitle: {
    fontSize: 22,
    lineHeight: 29,
    fontWeight: '800',
    color: DARK,
    textAlign: 'center',
    marginBottom: 10,
  },

  errorText: {
    fontSize: 14,
    lineHeight: 22,
    color: MUTED,
    textAlign: 'center',
    marginBottom: 24,
  },

  errorButton: {
    backgroundColor: GREEN,
    paddingHorizontal: 35,
    paddingVertical: 15,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },

  errorButtonText: {
    fontSize: 15,
    fontWeight: '800',
    color: WHITE,
  },

  gpsOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 22,
    zIndex: 50,
  },

  gpsCard: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: WHITE,
    borderRadius: 22,
    padding: 24,
    alignItems: 'center',
  },

  gpsIconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: GREEN_LIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },

  gpsTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: DARK,
    textAlign: 'center',
    marginBottom: 8,
  },

  gpsSubtitle: {
    fontSize: 13.5,
    lineHeight: 20,
    color: MUTED,
    textAlign: 'center',
    marginBottom: 20,
  },

  gpsActions: {
    width: '100%',
    gap: 10,
  },

  gpsPrimaryBtn: {
    backgroundColor: GREEN,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },

  gpsPrimaryBtnText: {
    color: WHITE,
    fontSize: 15,
    fontWeight: '800',
  },

  gpsSecondaryBtn: {
    backgroundColor: GREEN_LIGHT,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },

  gpsSecondaryBtnText: {
    color: GREEN,
    fontSize: 14,
    fontWeight: '700',
  },
});
