import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Dimensions,
  Easing,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

const PALETTE = {
  burgundyDeep: '#3B0918',
  burgundyRich: '#5E1126',
  warmOrange: '#EA580C',
  amberGold: '#FB923C',
  cream: '#FFF7ED',
  creamSoft: '#FED7AA',
};

/**
 * True full-screen circular color reveal overlay mounted at the app root.
 * Single native-driver progress value drives all circular expansion layers,
 * culinary emblem motion, and smooth reveal with zero React re-renders mid-flight.
 */
export const RestaurantRevealOverlay = ({
  transition,
  onCoveredScreen,
  onAnimationEnd,
  language = 'en',
}) => {
  const winDims = useWindowDimensions();
  const scrDims = Dimensions.get('screen');
  const fullWidth = Math.max(winDims.width || 0, scrDims.width || 0, 360);
  const fullHeight = Math.max(winDims.height || 0, scrDims.height || 0, 640);
  const isTamil = language === 'ta';

  // Single native progress value avoids competing timers & mid-animation React renders
  const revealProgress = useRef(new Animated.Value(0)).current;
  const overlayOpacity = useRef(new Animated.Value(1)).current;

  const coveredCbRef = useRef(onCoveredScreen);
  const endCbRef = useRef(onAnimationEnd);
  coveredCbRef.current = onCoveredScreen;
  endCbRef.current = onAnimationEnd;

  const originX = Number.isFinite(transition?.origin?.x)
    ? transition.origin.x + (transition.origin.width || 96) / 2
    : fullWidth * 0.52;
  const originY = Number.isFinite(transition?.origin?.y)
    ? transition.origin.y + (transition.origin.height || 36) / 2
    : 112;

  const maxRadius =
    Math.hypot(
      Math.max(originX, fullWidth - originX),
      Math.max(originY, fullHeight - originY),
    ) + 64;
  const diameter = Math.ceil(maxRadius * 2);
  const minScale = Math.max(
    0.014,
    Math.min(transition?.origin?.width || 44, transition?.origin?.height || 32) / diameter,
  );

  useEffect(() => {
    if (!transition?.active) return undefined;

    let cancelled = false;
    let swapRaf = null;
    let activeAnim = null;

    if (transition.direction === 'enter') {
      revealProgress.setValue(0);
      overlayOpacity.setValue(1);

      // Step 1: Smooth cubic-bezier expansion from button until 100% screen is covered
      activeAnim = Animated.timing(revealProgress, {
        toValue: 1,
        duration: 460,
        easing: Easing.bezier(0.22, 1, 0.36, 1),
        useNativeDriver: true,
      });

      activeAnim.start(({ finished }) => {
        if (cancelled || !finished) return;

        // Swap underlying screen while 100% covered in burgundy/orange
        if (coveredCbRef.current) {
          coveredCbRef.current();
        }

        // Wait a beat for Restaurant screen commit, then dissolve cleanly
        swapRaf = setTimeout(() => {
          if (cancelled) return;
          activeAnim = Animated.timing(overlayOpacity, {
            toValue: 0,
            duration: 240,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          });
          activeAnim.start(({ finished: outDone }) => {
            if (!cancelled && outDone && endCbRef.current) {
              endCbRef.current();
            }
          });
        }, 140);
      });

      return () => {
        cancelled = true;
        if (swapRaf) clearTimeout(swapRaf);
        if (activeAnim) activeAnim.stop();
      };
    }

    // Reverse transition: fade in full burgundy/orange cover -> restore Home beneath -> shrink back into button
    revealProgress.setValue(1);
    overlayOpacity.setValue(0);

    activeAnim = Animated.timing(overlayOpacity, {
      toValue: 1,
      duration: 120,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    });

    activeAnim.start(({ finished }) => {
      if (cancelled || !finished) return;

      if (coveredCbRef.current) {
        coveredCbRef.current();
      }

      swapRaf = setTimeout(() => {
        if (cancelled) return;
        activeAnim = Animated.parallel([
          Animated.timing(revealProgress, {
            toValue: 0,
            duration: 420,
            easing: Easing.bezier(0.4, 0, 0.2, 1),
            useNativeDriver: true,
          }),
          Animated.sequence([
            Animated.delay(300),
            Animated.timing(overlayOpacity, {
              toValue: 0,
              duration: 120,
              easing: Easing.out(Easing.quad),
              useNativeDriver: true,
            }),
          ]),
        ]);
        activeAnim.start(({ finished: backDone }) => {
          if (!cancelled && backDone && endCbRef.current) {
            endCbRef.current();
          }
        });
      }, 60);
    });

    return () => {
      cancelled = true;
      if (swapRaf) clearTimeout(swapRaf);
      if (activeAnim) activeAnim.stop();
    };
  }, [transition?.id]);

  if (!transition?.active) return null;

  // Staggered concentric waves interpolated strictly from single native revealProgress
  const outerScale = revealProgress.interpolate({
    inputRange: [0, 0.85, 1],
    outputRange: [minScale, 0.96, 1],
    extrapolate: 'clamp',
  });

  const midScale = revealProgress.interpolate({
    inputRange: [0, 0.08, 0.92, 1],
    outputRange: [minScale, minScale, 0.97, 1],
    extrapolate: 'clamp',
  });

  const coreScale = revealProgress.interpolate({
    inputRange: [0, 0.15, 1],
    outputRange: [minScale, minScale, 1],
    extrapolate: 'clamp',
  });

  const stageOpacity = revealProgress.interpolate({
    inputRange: [0, 0.35, 0.72, 1],
    outputRange: [0, 0, 1, 1],
    extrapolate: 'clamp',
  });

  const stageScale = revealProgress.interpolate({
    inputRange: [0, 0.35, 1],
    outputRange: [0.78, 0.8, 1],
    extrapolate: 'clamp',
  });

  const haloScale = revealProgress.interpolate({
    inputRange: [0, 0.35, 1],
    outputRange: [0.65, 0.72, 1.45],
    extrapolate: 'clamp',
  });

  const emblemSpin = revealProgress.interpolate({
    inputRange: [0, 0.35, 1],
    outputRange: ['-18deg', '-16deg', '0deg'],
    extrapolate: 'clamp',
  });

  const circleGeometry = {
    position: 'absolute',
    left: originX - maxRadius,
    top: originY - maxRadius,
    width: diameter,
    height: diameter,
    borderRadius: maxRadius,
  };

  return (
    <Animated.View
      pointerEvents="auto"
      style={[
        styles.overlayRoot,
        {
          width: fullWidth,
          height: fullHeight,
          opacity: overlayOpacity,
        },
      ]}
    >
      {/* Layer 1: Warm Saffron Orange Outer Wave */}
      <Animated.View
        style={[
          circleGeometry,
          {
            backgroundColor: PALETTE.warmOrange,
            transform: [{ scale: outerScale }],
          },
        ]}
      />

      {/* Layer 2: Rich Crimson-Burgundy Accent Wave */}
      <Animated.View
        style={[
          circleGeometry,
          {
            backgroundColor: PALETTE.burgundyRich,
            borderWidth: 3,
            borderColor: PALETTE.amberGold,
            transform: [{ scale: midScale }],
          },
        ]}
      />

      {/* Layer 3: Deep Burgundy Culinary Full Fill */}
      <Animated.View
        style={[
          circleGeometry,
          {
            backgroundColor: PALETTE.burgundyDeep,
            borderWidth: 2,
            borderColor: PALETTE.creamSoft,
            transform: [{ scale: coreScale }],
          },
        ]}
      />

      {/* Center Culinary Emblem & Subtle Animated Food Graphics */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.centerStage,
          {
            opacity: stageOpacity,
            transform: [{ scale: stageScale }],
          },
        ]}
      >
        <Animated.View
          style={[
            styles.haloRing,
            {
              transform: [{ scale: haloScale }],
            },
          ]}
        />

        <Animated.View
          style={[
            styles.medallionOuter,
            {
              transform: [{ rotate: emblemSpin }],
            },
          ]}
        >
          <View style={styles.medallionInner}>
            <MaterialCommunityIcons
              name="silverware-fork-knife"
              size={44}
              color={PALETTE.burgundyDeep}
            />
          </View>

          <View style={[styles.floatingFoodBadge, styles.badgeTopRight]}>
            <Ionicons name="flame" size={16} color={PALETTE.cream} />
          </View>
          <View style={[styles.floatingFoodBadge, styles.badgeBottomLeft]}>
            <MaterialCommunityIcons name="bowl-mix" size={16} color={PALETTE.cream} />
          </View>
        </Animated.View>

        <Text style={styles.kickerText}>
          {isTamil ? 'சுவையான உணவு உலகம்' : 'KADAI KITCHENS'}
        </Text>
        <Text style={styles.titleText}>
          {transition.direction === 'exit'
            ? (isTamil ? 'கடைகளுக்குத் திரும்புகிறது' : 'Returning to Stores')
            : (isTamil ? 'உணவகங்கள் திறக்கப்படுகின்றன' : 'Fresh Kitchens & Dining')}
        </Text>
        <View style={styles.accentDivider} />
        <Text style={styles.subtitleText}>
          {transition.direction === 'exit'
            ? (isTamil ? 'உங்கள் உள்ளூர் கடைகள் தயாராக உள்ளன' : 'Back to local shops & daily essentials')
            : (isTamil ? 'சூடான உணவுகள் நேரடியாக உங்கள் வீட்டிற்கு' : 'Chef-crafted meals delivered hot & fresh')}
        </Text>
      </Animated.View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  overlayRoot: {
    position: 'absolute',
    top: 0,
    left: 0,
    zIndex: 999999,
    elevation: 999999,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  centerStage: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  haloRing: {
    position: 'absolute',
    width: 150,
    height: 150,
    borderRadius: 75,
    borderWidth: 2,
    borderColor: PALETTE.amberGold,
    backgroundColor: 'rgba(234, 88, 12, 0.22)',
  },
  medallionOuter: {
    width: 108,
    height: 108,
    borderRadius: 54,
    backgroundColor: 'rgba(234, 88, 12, 0.26)',
    borderWidth: 2,
    borderColor: PALETTE.amberGold,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  medallionInner: {
    width: 82,
    height: 82,
    borderRadius: 41,
    backgroundColor: PALETTE.cream,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: PALETTE.warmOrange,
    shadowOpacity: 0.45,
    shadowRadius: 16,
    elevation: 8,
  },
  floatingFoodBadge: {
    position: 'absolute',
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: PALETTE.warmOrange,
    borderWidth: 1.5,
    borderColor: PALETTE.cream,
    justifyContent: 'center',
    alignItems: 'center',
  },
  badgeTopRight: {
    top: -4,
    right: -2,
  },
  badgeBottomLeft: {
    bottom: -4,
    left: -2,
  },
  kickerText: {
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: 2.4,
    color: PALETTE.amberGold,
    marginBottom: 6,
  },
  titleText: {
    fontSize: 24,
    fontWeight: '800',
    color: PALETTE.cream,
    textAlign: 'center',
    letterSpacing: -0.3,
  },
  accentDivider: {
    width: 44,
    height: 3,
    borderRadius: 2,
    backgroundColor: PALETTE.warmOrange,
    marginVertical: 12,
  },
  subtitleText: {
    fontSize: 13.5,
    fontWeight: '500',
    color: PALETTE.creamSoft,
    textAlign: 'center',
    lineHeight: 19,
  },
});

export default RestaurantRevealOverlay;
