import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Dimensions,
  Easing,
  StyleSheet,
  View,
} from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

// Single shared native-driven shimmer loop so all visible placeholders sweep in sync.
const sharedShimmerProgress = new Animated.Value(0);
let activeSkeletonUsers = 0;
let sharedLoopAnimation = null;
let reduceMotionCached = false;
let gradientCounter = 0;

AccessibilityInfo.isReduceMotionEnabled()
  .then(enabled => {
    reduceMotionCached = Boolean(enabled);
  })
  .catch(() => {});

const retainShimmerLoop = () => {
  activeSkeletonUsers += 1;
  if (activeSkeletonUsers === 1 && !reduceMotionCached) {
    sharedShimmerProgress.setValue(0);
    sharedLoopAnimation = Animated.loop(
      Animated.timing(sharedShimmerProgress, {
        toValue: 1,
        duration: 1150,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      }),
    );
    sharedLoopAnimation.start();
  }
};

const releaseShimmerLoop = () => {
  activeSkeletonUsers = Math.max(0, activeSkeletonUsers - 1);
  if (activeSkeletonUsers === 0 && sharedLoopAnimation) {
    sharedLoopAnimation.stop();
    sharedLoopAnimation = null;
    sharedShimmerProgress.setValue(0);
  }
};

/**
 * @param {object} props
 * @param {number | string} [props.width]
 * @param {number | string} [props.height]
 * @param {number} [props.borderRadius]
 * @param {number} [props.aspectRatio]
 * @param {boolean} [props.isDarkMode]
 * @param {import('react-native').StyleProp<import('react-native').ViewStyle>} [props.style]
 * @param {React.ReactNode} [props.children]
 */
export function ShimmerBox({
  width = '100%',
  height = 14,
  borderRadius = 8,
  aspectRatio = undefined,
  isDarkMode = false,
  style = undefined,
  children = null,
}) {
  const numericWidth = typeof width === 'number' ? width : null;
  const [measuredWidth, setMeasuredWidth] = useState(numericWidth || 160);
  const gradIdRef = useRef(`kadai_sk_${++gradientCounter}`);

  useEffect(() => {
    retainShimmerLoop();
    return () => releaseShimmerLoop();
  }, []);

  const baseColor = isDarkMode
    ? 'rgba(255, 255, 255, 0.08)'
    : 'rgba(148, 163, 184, 0.22)';
  const highlightColor = isDarkMode
    ? 'rgba(255, 255, 255, 0.16)'
    : 'rgba(255, 255, 255, 0.72)';

  const effectiveWidth = numericWidth || measuredWidth;
  const shimmerBandWidth = Math.max(64, Math.round(effectiveWidth * 0.65));

  const translateX = sharedShimmerProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [-shimmerBandWidth, effectiveWidth + shimmerBandWidth],
  });

  return (
    <View
      onLayout={
        numericWidth
          ? undefined
          : event => {
              const nextW = Math.round(event.nativeEvent.layout.width);
              if (nextW > 0 && Math.abs(nextW - measuredWidth) > 2) {
                setMeasuredWidth(nextW);
              }
            }
      }
      style={[
        {
          width,
          height: aspectRatio ? undefined : height,
          aspectRatio,
          borderRadius,
          backgroundColor: baseColor,
          overflow: 'hidden',
        },
        style,
      ]}
    >
      {!reduceMotionCached && (
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFillObject,
            {
              width: shimmerBandWidth,
              transform: [{ translateX }],
            },
          ]}
        >
          <Svg width="100%" height="100%">
            <Defs>
              <LinearGradient
                id={gradIdRef.current}
                x1="0"
                y1="0.2"
                x2="1"
                y2="0.8"
              >
                <Stop offset="0" stopColor={highlightColor} stopOpacity="0" />
                <Stop offset="0.5" stopColor={highlightColor} stopOpacity="1" />
                <Stop offset="1" stopColor={highlightColor} stopOpacity="0" />
              </LinearGradient>
            </Defs>
            <Rect
              x="0"
              y="0"
              width="100%"
              height="100%"
              fill={`url(#${gradIdRef.current})`}
            />
          </Svg>
        </Animated.View>
      )}
      {children}
    </View>
  );
}

/**
 * @param {object} props
 * @param {number | string} [props.width]
 * @param {number | string} [props.height]
 * @param {number} [props.borderRadius]
 * @param {boolean} [props.isDarkMode]
 * @param {import('react-native').StyleProp<import('react-native').ViewStyle>} [props.style]
 */
export function ShimmerTextLine({
  width = '80%',
  height = 12,
  borderRadius = 6,
  isDarkMode = false,
  style = undefined,
}) {
  return (
    <ShimmerBox
      width={width}
      height={height}
      borderRadius={borderRadius}
      isDarkMode={isDarkMode}
      style={style}
    />
  );
}

export function ShopSidebarSkeleton({ isDarkMode = true, count = 6 }) {
  return (
    <View style={styles.sidebarList}>
      {Array.from({ length: count }).map((_, index) => (
        <View key={`sk_rail_${index}`} style={styles.sidebarItem}>
          <ShimmerBox
            width={50}
            height={50}
            borderRadius={25}
            isDarkMode={isDarkMode}
          />
          <ShimmerTextLine
            width={50}
            height={9}
            borderRadius={4}
            isDarkMode={isDarkMode}
            style={{ marginTop: 6 }}
          />
          <ShimmerTextLine
            width={34}
            height={8}
            borderRadius={4}
            isDarkMode={isDarkMode}
            style={{ marginTop: 4 }}
          />
        </View>
      ))}
    </View>
  );
}

export function OffersCarouselSkeleton({ isDarkMode = true, count = 3 }) {
  const cardBg = isDarkMode ? '#0E1710' : '#FFFFFF';
  const cardBorder = isDarkMode
    ? 'rgba(34, 197, 94, 0.16)'
    : 'rgba(22, 163, 74, 0.12)';

  return (
    <View style={styles.offersRow}>
      {Array.from({ length: count }).map((_, index) => (
        <View
          key={`sk_offer_${index}`}
          style={[
            styles.offerCard,
            { backgroundColor: cardBg, borderColor: cardBorder },
          ]}
        >
          <ShimmerBox
            width="100%"
            height={90}
            borderRadius={0}
            isDarkMode={isDarkMode}
          />
          <View style={styles.offerCardBody}>
            <ShimmerTextLine width="62%" height={9} isDarkMode={isDarkMode} />
            <ShimmerTextLine width="88%" height={12} isDarkMode={isDarkMode} />
            <View style={styles.rowGap6}>
              <ShimmerTextLine width={44} height={14} isDarkMode={isDarkMode} />
              <ShimmerTextLine width={28} height={10} isDarkMode={isDarkMode} />
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

export function HomeProductGridSkeleton({ isDarkMode = true, count = 6 }) {
  const cardBg = isDarkMode ? '#16231B' : '#FFFFFF';
  const cardBorder = isDarkMode
    ? 'rgba(255, 255, 255, 0.08)'
    : 'rgba(0, 0, 0, 0.07)';

  return (
    <View style={styles.homeGrid}>
      {Array.from({ length: count }).map((_, index) => (
        <View
          key={`sk_home_prod_${index}`}
          style={[
            styles.homeProductCard,
            { backgroundColor: cardBg, borderColor: cardBorder },
          ]}
        >
          <ShimmerBox
            width="100%"
            height={122}
            borderRadius={0}
            isDarkMode={isDarkMode}
          />
          <View style={styles.homeWeightAddRow}>
            <ShimmerTextLine width={46} height={11} isDarkMode={isDarkMode} />
            <ShimmerBox
              width={66}
              height={32}
              borderRadius={8}
              isDarkMode={isDarkMode}
            />
          </View>
          <View style={styles.homeCardBody}>
            <View style={styles.rowGap6}>
              <ShimmerTextLine width={48} height={15} isDarkMode={isDarkMode} />
              <ShimmerTextLine width={30} height={11} isDarkMode={isDarkMode} />
            </View>
            <ShimmerTextLine
              width="92%"
              height={12}
              isDarkMode={isDarkMode}
              style={{ marginTop: 6 }}
            />
            <ShimmerTextLine
              width="68%"
              height={12}
              isDarkMode={isDarkMode}
              style={{ marginTop: 4 }}
            />
            <ShimmerTextLine
              width={44}
              height={9}
              isDarkMode={isDarkMode}
              style={{ marginTop: 6 }}
            />
          </View>
        </View>
      ))}
    </View>
  );
}

export function FoodMenuSkeleton({ isDarkMode = true, count = 4 }) {
  const cardBg = isDarkMode ? '#132018' : '#FFFFFF';
  const cardBorder = isDarkMode
    ? 'rgba(255, 255, 255, 0.08)'
    : 'rgba(0, 0, 0, 0.06)';

  return (
    <View style={styles.foodList}>
      {Array.from({ length: count }).map((_, index) => (
        <View
          key={`sk_food_${index}`}
          style={[
            styles.foodCard,
            { backgroundColor: cardBg, borderColor: cardBorder },
          ]}
        >
          <View style={styles.foodLeft}>
            <View style={styles.rowGap6}>
              <ShimmerBox
                width={14}
                height={14}
                borderRadius={3}
                isDarkMode={isDarkMode}
              />
              <ShimmerTextLine width={64} height={10} isDarkMode={isDarkMode} />
            </View>
            <ShimmerTextLine
              width="86%"
              height={14}
              isDarkMode={isDarkMode}
              style={{ marginTop: 8 }}
            />
            <ShimmerTextLine
              width={54}
              height={14}
              isDarkMode={isDarkMode}
              style={{ marginTop: 6 }}
            />
            <ShimmerTextLine
              width="94%"
              height={10}
              isDarkMode={isDarkMode}
              style={{ marginTop: 8 }}
            />
            <ShimmerTextLine
              width="70%"
              height={10}
              isDarkMode={isDarkMode}
              style={{ marginTop: 4 }}
            />
          </View>
          <View style={styles.foodRight}>
            <ShimmerBox
              width={90}
              height={90}
              borderRadius={14}
              isDarkMode={isDarkMode}
            />
          </View>
        </View>
      ))}
    </View>
  );
}

export function CategoryGridSkeleton({ isDarkMode = true, count = 8 }) {
  const cardBg = isDarkMode ? '#132018' : '#F1F5F9';
  const cardBorder = isDarkMode
    ? 'rgba(255,255,255,0.08)'
    : 'rgba(0,0,0,0.06)';

  return (
    <View style={styles.categoryGrid}>
      {Array.from({ length: count }).map((_, index) => (
        <View
          key={`sk_cat_${index}`}
          style={[
            styles.categoryCard,
            { backgroundColor: cardBg, borderColor: cardBorder },
          ]}
        >
          <ShimmerBox
            width={22}
            height={22}
            borderRadius={6}
            isDarkMode={isDarkMode}
          />
          <ShimmerTextLine
            width="64%"
            height={11}
            isDarkMode={isDarkMode}
            style={{ marginLeft: 8 }}
          />
        </View>
      ))}
    </View>
  );
}

export function LegacyHomeSkeleton({ isDarkMode = false }) {
  const cardBg = isDarkMode ? '#1D2939' : '#FFFFFF';
  const prodWidth = (SCREEN_WIDTH - 40) / 2;

  return (
    <View style={styles.legacyWrap}>
      {/* Category row */}
      <View style={styles.legacySectionHeader}>
        <ShimmerTextLine width={140} height={17} isDarkMode={isDarkMode} />
        <ShimmerTextLine width={180} height={10} isDarkMode={isDarkMode} style={{ marginTop: 6 }} />
      </View>
      <View style={styles.legacyCatRow}>
        {Array.from({ length: 5 }).map((_, i) => (
          <View key={`sk_lcat_${i}`} style={styles.legacyCatItem}>
            <ShimmerBox width={46} height={46} borderRadius={23} isDarkMode={isDarkMode} />
            <ShimmerTextLine width={52} height={10} isDarkMode={isDarkMode} style={{ marginTop: 6 }} />
          </View>
        ))}
      </View>

      {/* Nearby stores row */}
      <View style={[styles.legacySectionHeader, { marginTop: 18 }]}>
        <ShimmerTextLine width={130} height={17} isDarkMode={isDarkMode} />
        <ShimmerTextLine width={170} height={10} isDarkMode={isDarkMode} style={{ marginTop: 6 }} />
      </View>
      <View style={styles.legacyStoreRow}>
        {Array.from({ length: 4 }).map((_, i) => (
          <View key={`sk_lstore_${i}`} style={styles.legacyStoreItem}>
            <ShimmerBox width={86} height={86} borderRadius={43} isDarkMode={isDarkMode} />
            <ShimmerTextLine width={74} height={11} isDarkMode={isDarkMode} style={{ marginTop: 8 }} />
            <ShimmerTextLine width={48} height={9} isDarkMode={isDarkMode} style={{ marginTop: 4 }} />
          </View>
        ))}
      </View>

      {/* 2-Column Product Grid */}
      <View style={[styles.legacySectionHeader, { marginTop: 22 }]}>
        <ShimmerTextLine width={120} height={17} isDarkMode={isDarkMode} />
      </View>
      <View style={styles.legacyProdGrid}>
        {Array.from({ length: 4 }).map((_, i) => (
          <View
            key={`sk_lprod_${i}`}
            style={[
              styles.legacyProdCard,
              { width: prodWidth, backgroundColor: cardBg },
            ]}
          >
            <ShimmerBox
              width="100%"
              height={Math.min(154, SCREEN_WIDTH * 0.36)}
              borderRadius={0}
              isDarkMode={isDarkMode}
            />
            <View style={{ padding: 10 }}>
              <ShimmerTextLine width="90%" height={13} isDarkMode={isDarkMode} />
              <ShimmerTextLine width="65%" height={13} isDarkMode={isDarkMode} style={{ marginTop: 5 }} />
              <ShimmerTextLine width="45%" height={10} isDarkMode={isDarkMode} style={{ marginTop: 6 }} />
              <View style={[styles.rowBetween, { marginTop: 10 }]}>
                <ShimmerTextLine width={56} height={16} isDarkMode={isDarkMode} />
                <ShimmerBox width={40} height={40} borderRadius={13} isDarkMode={isDarkMode} />
              </View>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

/**
 * @param {{ cardWidth?: number, isDarkMode?: boolean, count?: number }} props
 */
export function ShopProductsSkeleton({ cardWidth = undefined, isDarkMode = false, count = 6 }) {
  const effectiveCardWidth = cardWidth || (SCREEN_WIDTH - 40) / 2;

  return (
    <View style={styles.shopGrid}>
      {Array.from({ length: count }).map((_, index) => (
        <View
          key={`sk_sp_${index}`}
          style={[styles.shopProdCard, { width: effectiveCardWidth }]}
        >
          <ShimmerBox
            width="100%"
            height={effectiveCardWidth * 0.92}
            borderRadius={0}
            isDarkMode={isDarkMode}
          />
          <View style={styles.shopProdBody}>
            <ShimmerTextLine width="92%" height={14} isDarkMode={isDarkMode} />
            <ShimmerTextLine
              width="66%"
              height={14}
              isDarkMode={isDarkMode}
              style={{ marginTop: 5 }}
            />
            <View style={[styles.rowBetween, { marginTop: 8 }]}>
              <ShimmerTextLine width={56} height={10} isDarkMode={isDarkMode} />
              <ShimmerTextLine width={32} height={10} isDarkMode={isDarkMode} />
            </View>
            <View style={[styles.rowBetween, { marginTop: 10, marginBottom: 10 }]}>
              <ShimmerTextLine width={54} height={17} isDarkMode={isDarkMode} />
              <ShimmerTextLine width={38} height={10} isDarkMode={isDarkMode} />
            </View>
            <ShimmerBox
              width="100%"
              height={42}
              borderRadius={14}
              isDarkMode={isDarkMode}
            />
          </View>
        </View>
      ))}
    </View>
  );
}

export function ProductDetailsSkeleton({ isDarkMode = false }) {
  const cardBg = isDarkMode ? '#16231B' : '#FFFFFF';
  return (
    <View style={styles.pdWrap}>
      <ShimmerBox
        width="100%"
        height={310}
        borderRadius={0}
        isDarkMode={isDarkMode}
      />
      <View style={[styles.pdCard, { backgroundColor: cardBg }]}>
        <View style={styles.rowBetween}>
          <ShimmerTextLine width={96} height={22} borderRadius={11} isDarkMode={isDarkMode} />
          <ShimmerTextLine width={74} height={22} borderRadius={11} isDarkMode={isDarkMode} />
        </View>
        <ShimmerTextLine width="88%" height={20} isDarkMode={isDarkMode} style={{ marginTop: 14 }} />
        <ShimmerTextLine width="62%" height={20} isDarkMode={isDarkMode} style={{ marginTop: 6 }} />
        <View style={[styles.rowGap6, { marginTop: 14 }]}>
          <ShimmerTextLine width={76} height={26} isDarkMode={isDarkMode} />
          <ShimmerTextLine width={48} height={14} isDarkMode={isDarkMode} />
        </View>
      </View>
      <View style={[styles.pdCard, { backgroundColor: cardBg }]}>
        <ShimmerTextLine width={140} height={15} isDarkMode={isDarkMode} />
        <ShimmerTextLine width="95%" height={12} isDarkMode={isDarkMode} style={{ marginTop: 12 }} />
        <ShimmerTextLine width="88%" height={12} isDarkMode={isDarkMode} style={{ marginTop: 6 }} />
        <ShimmerTextLine width="72%" height={12} isDarkMode={isDarkMode} style={{ marginTop: 6 }} />
      </View>
    </View>
  );
}

export function ProductOffersSkeleton({ isDarkMode = false, count = 2 }) {
  const cardBg = isDarkMode ? '#16231B' : '#FFFFFF';
  const borderColor = isDarkMode ? 'rgba(255,255,255,0.08)' : '#e2e8f0';

  return (
    <View style={{ gap: 10 }}>
      {Array.from({ length: count }).map((_, index) => (
        <View
          key={`sk_pdoffer_${index}`}
          style={[styles.pdOfferCard, { backgroundColor: cardBg, borderColor }]}
        >
          <View style={styles.pdOfferTop}>
            <ShimmerBox width={66} height={66} borderRadius={14} isDarkMode={isDarkMode} />
            <View style={{ flex: 1, marginLeft: 10 }}>
              <ShimmerTextLine width="72%" height={14} isDarkMode={isDarkMode} />
              <ShimmerTextLine width="46%" height={12} isDarkMode={isDarkMode} style={{ marginTop: 7 }} />
              <ShimmerTextLine width="36%" height={10} isDarkMode={isDarkMode} style={{ marginTop: 6 }} />
            </View>
          </View>
          <View style={[styles.pdOfferBottom, { borderTopColor: borderColor }]}>
            <ShimmerTextLine width={64} height={18} isDarkMode={isDarkMode} />
            <ShimmerBox width={86} height={38} borderRadius={12} isDarkMode={isDarkMode} />
          </View>
        </View>
      ))}
    </View>
  );
}

export function CartSkeleton({ isDarkMode = false }) {
  const sectionBg = isDarkMode ? '#16231B' : '#FFFFFF';

  return (
    <View style={styles.cartWrap}>
      <View style={styles.cartScroll}>
        {[0, 1].map(sectionIdx => (
          <View
            key={`sk_cart_sec_${sectionIdx}`}
            style={[styles.cartSection, { backgroundColor: sectionBg }]}
          >
            <View style={styles.cartSectionHeader}>
              <ShimmerTextLine width="48%" height={15} isDarkMode={isDarkMode} />
              <ShimmerTextLine width={92} height={24} borderRadius={12} isDarkMode={isDarkMode} />
            </View>
            {[0, 1].map(itemIdx => (
              <View key={`sk_cart_item_${sectionIdx}_${itemIdx}`} style={styles.cartItemRow}>
                <ShimmerBox width={82} height={82} borderRadius={12} isDarkMode={isDarkMode} />
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <ShimmerTextLine width="82%" height={15} isDarkMode={isDarkMode} />
                  <ShimmerTextLine width="44%" height={12} isDarkMode={isDarkMode} style={{ marginTop: 6 }} />
                  <ShimmerTextLine width={68} height={16} isDarkMode={isDarkMode} style={{ marginTop: 6 }} />
                  <ShimmerBox
                    width={106}
                    height={32}
                    borderRadius={8}
                    isDarkMode={isDarkMode}
                    style={{ marginTop: 8 }}
                  />
                </View>
              </View>
            ))}
          </View>
        ))}
      </View>

      <View style={[styles.cartBillBox, { backgroundColor: sectionBg }]}>
        <View style={styles.rowBetween}>
          <ShimmerTextLine width={90} height={13} isDarkMode={isDarkMode} />
          <ShimmerTextLine width={28} height={13} isDarkMode={isDarkMode} />
        </View>
        <View style={[styles.rowBetween, { marginTop: 10 }]}>
          <ShimmerTextLine width={120} height={13} isDarkMode={isDarkMode} />
          <ShimmerTextLine width={42} height={13} isDarkMode={isDarkMode} />
        </View>
        <View style={[styles.rowBetween, { marginTop: 14 }]}>
          <ShimmerTextLine width={136} height={16} isDarkMode={isDarkMode} />
          <ShimmerTextLine width={74} height={20} isDarkMode={isDarkMode} />
        </View>
        <ShimmerBox
          width="100%"
          height={50}
          borderRadius={12}
          isDarkMode={isDarkMode}
          style={{ marginTop: 16 }}
        />
      </View>
    </View>
  );
}

export function OrdersSkeleton({ isDarkMode = false, count = 3 }) {
  const cardBg = isDarkMode ? '#16231B' : '#FFFFFF';
  const boxBg = isDarkMode ? '#0F1812' : '#F8FAFC';

  return (
    <View style={styles.ordersWrap}>
      {Array.from({ length: count }).map((_, index) => (
        <View
          key={`sk_order_${index}`}
          style={[styles.orderCard, { backgroundColor: cardBg }]}
        >
          <View style={styles.rowBetween}>
            <ShimmerTextLine width={120} height={15} isDarkMode={isDarkMode} />
            <ShimmerTextLine width={88} height={24} borderRadius={12} isDarkMode={isDarkMode} />
          </View>
          <ShimmerTextLine width={145} height={11} isDarkMode={isDarkMode} style={{ marginTop: 8 }} />
          <View style={[styles.orderShopBox, { backgroundColor: boxBg }]}>
            <View style={styles.rowBetween}>
              <ShimmerTextLine width="52%" height={13} isDarkMode={isDarkMode} />
              <ShimmerTextLine width={64} height={20} borderRadius={10} isDarkMode={isDarkMode} />
            </View>
            <View style={styles.orderProdRow}>
              <ShimmerBox width={55} height={55} borderRadius={8} isDarkMode={isDarkMode} />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <ShimmerTextLine width="78%" height={13} isDarkMode={isDarkMode} />
                <ShimmerTextLine width="42%" height={11} isDarkMode={isDarkMode} style={{ marginTop: 6 }} />
              </View>
              <ShimmerTextLine width={48} height={14} isDarkMode={isDarkMode} />
            </View>
          </View>
          <View style={[styles.rowBetween, { marginTop: 14 }]}>
            <ShimmerTextLine width={130} height={15} isDarkMode={isDarkMode} />
            <ShimmerTextLine width={72} height={18} isDarkMode={isDarkMode} />
          </View>
        </View>
      ))}
    </View>
  );
}

export function TrackOrderSkeleton({ isDarkMode = true }) {
  const cardBg = isDarkMode ? '#132018' : '#FFFFFF';
  const borderColor = isDarkMode ? 'rgba(255,255,255,0.08)' : '#e2e8f0';

  return (
    <View style={styles.trackWrap}>
      <ShimmerBox width="100%" height={200} borderRadius={18} isDarkMode={isDarkMode} />
      <View style={[styles.trackCard, { backgroundColor: cardBg, borderColor }]}>
        <View style={styles.rowBetween}>
          <ShimmerTextLine width={130} height={16} isDarkMode={isDarkMode} />
          <ShimmerTextLine width={84} height={24} borderRadius={12} isDarkMode={isDarkMode} />
        </View>
        <ShimmerTextLine width="64%" height={12} isDarkMode={isDarkMode} style={{ marginTop: 8 }} />
        {[0, 1, 2, 3].map(step => (
          <View key={`sk_track_step_${step}`} style={styles.trackStepRow}>
            <ShimmerBox width={22} height={22} borderRadius={11} isDarkMode={isDarkMode} />
            <ShimmerTextLine
              width={step % 2 === 0 ? '58%' : '46%'}
              height={13}
              isDarkMode={isDarkMode}
              style={{ marginLeft: 12 }}
            />
          </View>
        ))}
      </View>
      <View style={[styles.trackCard, { backgroundColor: cardBg, borderColor }]}>
        <ShimmerTextLine width={110} height={14} isDarkMode={isDarkMode} />
        <View style={[styles.trackStepRow, { marginTop: 12 }]}>
          <ShimmerBox width={48} height={48} borderRadius={10} isDarkMode={isDarkMode} />
          <View style={{ flex: 1, marginLeft: 12 }}>
            <ShimmerTextLine width="74%" height={13} isDarkMode={isDarkMode} />
            <ShimmerTextLine width="42%" height={11} isDarkMode={isDarkMode} style={{ marginTop: 6 }} />
          </View>
        </View>
      </View>
    </View>
  );
}

export function InlineListSkeleton({ isDarkMode = true, count = 3, withAvatar = true }) {
  const cardBg = isDarkMode ? 'rgba(255,255,255,0.04)' : '#FFFFFF';
  const borderColor = isDarkMode ? 'rgba(255,255,255,0.08)' : '#e2e8f0';

  return (
    <View style={{ gap: 10, width: '100%' }}>
      {Array.from({ length: count }).map((_, index) => (
        <View
          key={`sk_inline_${index}`}
          style={[styles.inlineRow, { backgroundColor: cardBg, borderColor }]}
        >
          {withAvatar && (
            <ShimmerBox
              width={40}
              height={40}
              borderRadius={12}
              isDarkMode={isDarkMode}
              style={{ marginRight: 12 }}
            />
          )}
          <View style={{ flex: 1 }}>
            <ShimmerTextLine width="64%" height={13} isDarkMode={isDarkMode} />
            <ShimmerTextLine
              width="88%"
              height={11}
              isDarkMode={isDarkMode}
              style={{ marginTop: 6 }}
            />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  rowGap6: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sidebarList: {
    width: '100%',
    alignItems: 'center',
  },
  sidebarItem: {
    width: '100%',
    alignItems: 'center',
    paddingVertical: 7,
    marginBottom: 4,
  },
  offersRow: {
    flexDirection: 'row',
    paddingHorizontal: 8,
    gap: 10,
  },
  offerCard: {
    width: 148,
    borderRadius: 14,
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  offerCardBody: {
    padding: 8,
    gap: 6,
  },
  homeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  homeProductCard: {
    width: '48.5%',
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
    marginBottom: 8,
  },
  homeWeightAddRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingTop: 8,
    paddingBottom: 4,
  },
  homeCardBody: {
    paddingHorizontal: 8,
    paddingTop: 4,
    paddingBottom: 10,
  },
  foodList: {
    gap: 10,
  },
  foodCard: {
    flexDirection: 'row',
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
  },
  foodLeft: {
    flex: 1,
    paddingRight: 10,
  },
  foodRight: {
    width: 92,
    alignItems: 'center',
  },
  categoryGrid: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
  },
  categoryCard: {
    width: '48.5%',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
  },
  legacyWrap: {
    paddingTop: 14,
    paddingBottom: 40,
  },
  legacySectionHeader: {
    paddingHorizontal: 14,
    marginBottom: 10,
  },
  legacyCatRow: {
    flexDirection: 'row',
    paddingHorizontal: 14,
    gap: 12,
  },
  legacyCatItem: {
    width: 68,
    alignItems: 'center',
  },
  legacyStoreRow: {
    flexDirection: 'row',
    paddingHorizontal: 14,
    gap: 12,
  },
  legacyStoreItem: {
    width: 106,
    alignItems: 'center',
  },
  legacyProdGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
  },
  legacyProdCard: {
    borderRadius: 17,
    marginBottom: 11,
    overflow: 'hidden',
  },
  shopGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 4,
  },
  shopProdCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    marginBottom: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#edf2ee',
  },
  shopProdBody: {
    paddingHorizontal: 11,
    paddingTop: 10,
    paddingBottom: 11,
  },
  pdWrap: {
    flex: 1,
  },
  pdCard: {
    marginHorizontal: 14,
    marginTop: 14,
    borderRadius: 18,
    padding: 16,
  },
  pdOfferCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 12,
  },
  pdOfferTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  pdOfferBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  cartWrap: {
    flex: 1,
    justifyContent: 'space-between',
  },
  cartScroll: {
    paddingHorizontal: 12,
    paddingTop: 12,
    gap: 12,
  },
  cartSection: {
    borderRadius: 16,
    padding: 12,
  },
  cartSectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 10,
    marginBottom: 6,
  },
  cartItemRow: {
    flexDirection: 'row',
    paddingVertical: 10,
  },
  cartBillBox: {
    padding: 20,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  ordersWrap: {
    padding: 16,
    gap: 12,
  },
  orderCard: {
    borderRadius: 16,
    padding: 16,
  },
  orderShopBox: {
    borderRadius: 12,
    padding: 12,
    marginTop: 12,
  },
  orderProdRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
  },
  trackWrap: {
    flex: 1,
    padding: 16,
    gap: 14,
  },
  trackCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
  },
  trackStepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
});
