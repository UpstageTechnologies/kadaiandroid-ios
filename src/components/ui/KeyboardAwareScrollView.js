import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import {
  Animated,
  Dimensions,
  Keyboard,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

/**
 * Tracks live keyboard height across Android & iOS without leaking subscriptions.
 * Uses keyboardWillShow/Hide on iOS for synchronized animation and keyboardDidShow/Hide on Android.
 */
export function useKeyboardState() {
  const [keyboardInfo, setKeyboardInfo] = useState({
    height: 0,
    screenY: 0,
    duration: 220,
    visible: false,
  });

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const onShow = event => {
      const end = event?.endCoordinates || {};
      const winH = Dimensions.get('window').height;
      const height = Math.max(0, Number(end.height || 0));
      const screenY =
        Number.isFinite(Number(end.screenY)) && Number(end.screenY) > 0
          ? Number(end.screenY)
          : Math.max(0, winH - height);
      setKeyboardInfo({
        height,
        screenY,
        duration: Number(event?.duration || 220),
        visible: height > 0,
      });
    };

    const onHide = event => {
      setKeyboardInfo({
        height: 0,
        screenY: Dimensions.get('window').height,
        duration: Number(event?.duration || 200),
        visible: false,
      });
    };

    const subShow = Keyboard.addListener(showEvent, onShow);
    const subHide = Keyboard.addListener(hideEvent, onHide);
    return () => {
      subShow.remove();
      subHide.remove();
    };
  }, []);

  return keyboardInfo;
}

/**
 * Fabric-safe KeyboardAwareScrollView:
 * - Dynamically measures overlap between ScrollView bottom & keyboard top (avoids double-padding under adjustResize while guaranteeing full visibility inside Modals & edge-to-edge Android)
 * - Auto-scrolls any focused TextInput (first, middle, last, or Next-chained) smoothly above keyboard
 * - Smoothly restores scroll position when the keyboard dismisses
 */
export const KeyboardAwareScrollView = forwardRef(
  (
    {
      children,
      style,
      contentContainerStyle,
      extraScrollHeight = 28,
      extraBottomPadding = 20,
      restoreScrollOnHide = true,
      keyboardShouldPersistTaps = 'handled',
      keyboardDismissMode,
      onScroll,
      onFocusCapture,
      ...restProps
    },
    ref,
  ) => {
    const scrollViewRef = useRef(null);
    const scrollYRef = useRef(0);
    const preKeyboardScrollYRef = useRef(0);
    const wasKeyboardVisibleRef = useRef(false);
    const activeFocusTargetRef = useRef(null);
    const timersRef = useRef([]);

    const keyboard = useKeyboardState();
    const keyboardRef = useRef(keyboard);
    keyboardRef.current = keyboard;

    const [overlapPadding, setOverlapPadding] = useState(0);
    const scrollViewHeightRef = useRef(0);

    useImperativeHandle(ref, () => scrollViewRef.current);

    const clearPendingTimers = useCallback(() => {
      while (timersRef.current.length > 0) {
        clearTimeout(timersRef.current.shift());
      }
    }, []);

    useEffect(() => () => clearPendingTimers(), [clearPendingTimers]);

    const scrollFocusedInputIntoView = useCallback(
      (explicitTarget = null, kbOverride = null) => {
        const kb = kbOverride || keyboardRef.current;
        if (!kb?.visible || kb.height <= 0) return;

        const svNode = scrollViewRef.current;
        if (!svNode || typeof svNode.measureInWindow !== 'function') return;

        const focusedNode =
          explicitTarget ||
          activeFocusTargetRef.current ||
          TextInput.State?.currentlyFocusedInput?.();

        if (!focusedNode || typeof focusedNode.measureInWindow !== 'function') {
          return;
        }

        svNode.measureInWindow((_sx, svY, _sw, svH) => {
          if (!Number.isFinite(svY) || !Number.isFinite(svH) || svH <= 0) return;
          scrollViewHeightRef.current = svH;

          const winH = Dimensions.get('window').height;
          const kbTop =
            kb.screenY > 0 && kb.screenY < winH
              ? kb.screenY
              : Math.max(0, winH - kb.height);
          const svBottom = svY + svH;
          const computedOverlap = Math.max(0, svBottom - kbTop);
          const targetSpacer =
            computedOverlap > 0 ? computedOverlap + extraBottomPadding : extraBottomPadding;

          setOverlapPadding(targetSpacer);

          requestAnimationFrame(() => {
            focusedNode.measureInWindow((_ix, iy, _iw, ih) => {
              if (!Number.isFinite(iy) || !Number.isFinite(ih)) return;
              const visibleBottom = Math.min(svBottom, kbTop) - extraScrollHeight;
              const visibleTop = svY + 14;
              const inputBottom = iy + ih;

              if (inputBottom > visibleBottom) {
                const delta = inputBottom - visibleBottom;
                svNode.scrollTo({
                  y: Math.max(0, scrollYRef.current + delta),
                  animated: true,
                });
              } else if (iy < visibleTop) {
                const deltaUp = visibleTop - iy;
                svNode.scrollTo({
                  y: Math.max(0, scrollYRef.current - deltaUp),
                  animated: true,
                });
              }
            });
          });
        });
      },
      [extraBottomPadding, extraScrollHeight],
    );

    useEffect(() => {
      clearPendingTimers();
      if (keyboard.visible && keyboard.height > 0) {
        if (!wasKeyboardVisibleRef.current) {
          preKeyboardScrollYRef.current = scrollYRef.current;
          wasKeyboardVisibleRef.current = true;
        }
        const t1 = setTimeout(() => scrollFocusedInputIntoView(null, keyboard), 60);
        const t2 = setTimeout(() => scrollFocusedInputIntoView(null, keyboard), 190);
        timersRef.current.push(t1, t2);
      } else if (wasKeyboardVisibleRef.current) {
        wasKeyboardVisibleRef.current = false;
        activeFocusTargetRef.current = null;
        if (restoreScrollOnHide) {
          const restoreY = preKeyboardScrollYRef.current;
          const tRestore = setTimeout(() => {
            scrollViewRef.current?.scrollTo?.({
              y: Math.max(0, restoreY),
              animated: true,
            });
          }, 40);
          const tClear = setTimeout(() => {
            setOverlapPadding(0);
          }, 220);
          timersRef.current.push(tRestore, tClear);
        } else {
          setOverlapPadding(0);
        }
      }
    }, [
      keyboard.visible,
      keyboard.height,
      keyboard.screenY,
      keyboard.duration,
      clearPendingTimers,
      restoreScrollOnHide,
      scrollFocusedInputIntoView,
    ]);

    const handleFocusCapture = useCallback(
      event => {
        if (onFocusCapture) onFocusCapture(event);
        const target =
          event?.nativeEvent?.target &&
          typeof event.nativeEvent.target?.measureInWindow === 'function'
            ? event.nativeEvent.target
            : TextInput.State?.currentlyFocusedInput?.();
        if (target) {
          activeFocusTargetRef.current = target;
        }
        if (keyboardRef.current?.visible) {
          const t = setTimeout(() => scrollFocusedInputIntoView(target), 65);
          timersRef.current.push(t);
        }
      },
      [onFocusCapture, scrollFocusedInputIntoView],
    );

    const handleScroll = useCallback(
      event => {
        scrollYRef.current = event?.nativeEvent?.contentOffset?.y || 0;
        if (onScroll) onScroll(event);
      },
      [onScroll],
    );

    return (
      <ScrollView
        ref={scrollViewRef}
        style={style}
        contentContainerStyle={[styles.defaultContent, contentContainerStyle]}
        keyboardShouldPersistTaps={keyboardShouldPersistTaps}
        keyboardDismissMode={
          keyboardDismissMode || (Platform.OS === 'ios' ? 'interactive' : 'on-drag')
        }
        scrollEventThrottle={16}
        onScroll={handleScroll}
        onFocusCapture={handleFocusCapture}
        {...restProps}
      >
        {children}
        {overlapPadding > 0 ? (
          <View style={{ height: overlapPadding }} pointerEvents="none" />
        ) : null}
      </ScrollView>
    );
  },
);

const styles = StyleSheet.create({
  defaultContent: {
    flexGrow: 1,
  },
});

export default KeyboardAwareScrollView;
