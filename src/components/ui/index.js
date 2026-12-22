import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { colors, radius, shadow, spacing, type } from '../../theme/tokens';

export function PrimaryButton({ title, onPress, loading, disabled, icon, style, textStyle }) {
  return <Pressable disabled={disabled || loading} onPress={onPress} style={({ pressed }) => [styles.primary, (disabled || loading) && styles.disabled, pressed && styles.pressed, style]}>{loading ? <ActivityIndicator color="#fff" /> : <><Text style={[styles.primaryText, textStyle]}>{title}</Text>{icon ? <Icon name={icon} size={18} color="#fff" style={styles.buttonIcon} /> : null}</>}</Pressable>;
}
export function IconButton({ icon, label, onPress, badge, dark = false, style }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={8} style={({ pressed }) => [styles.iconButton, dark && styles.iconButtonDark, pressed && styles.pressed, style]}><Icon name={icon} size={21} color={dark ? '#fff' : colors.ink} />{badge ? <View style={styles.badge}><Text style={styles.badgeText}>{badge > 99 ? '99+' : badge}</Text></View> : null}</Pressable>;
}
export function StatusBadge({ status }) { const value = String(status || 'Order Placed'); const palette = value === 'Delivered' ? [colors.successSoft, colors.success] : value === 'Rejected' ? [colors.dangerSoft, colors.danger] : value === 'Out For Delivery' ? [colors.brandSoft, colors.brand] : [colors.warningSoft, colors.warning]; return <View style={[styles.status, { backgroundColor: palette[0] }]}><Text numberOfLines={1} style={[styles.statusText, { color: palette[1] }]}>{value}</Text></View>; }
export function SectionHeader({ title, action, onPress }) { return <View style={styles.sectionHeader}><Text style={styles.sectionTitle}>{title}</Text>{action ? <Pressable onPress={onPress} hitSlop={8}><Text style={styles.sectionAction}>{action}</Text></Pressable> : null}</View>; }
export function EmptyState({ icon = 'package-variant-closed', title, description, action, onPress }) { return <View style={styles.empty}><View style={styles.emptyIcon}><Icon name={icon} size={28} color={colors.brand} /></View><Text style={styles.emptyTitle}>{title}</Text>{description ? <Text style={styles.emptyDescription}>{description}</Text> : null}{action ? <PrimaryButton title={action} onPress={onPress} style={styles.emptyAction} /> : null}</View>; }
export function Divider() { return <View style={styles.divider} />; }
export {
  ShimmerBox,
  ShimmerTextLine,
  ShopSidebarSkeleton,
  OffersCarouselSkeleton,
  HomeProductGridSkeleton,
  FoodMenuSkeleton,
  CategoryGridSkeleton,
  LegacyHomeSkeleton,
  ShopProductsSkeleton,
  ProductDetailsSkeleton,
  ProductOffersSkeleton,
  CartSkeleton,
  OrdersSkeleton,
  TrackOrderSkeleton,
  InlineListSkeleton,
} from './Skeleton';
export { KeyboardAwareScrollView, useKeyboardState } from './KeyboardAwareScrollView';
const styles = StyleSheet.create({
  primary: { minHeight: 50, borderRadius: radius.md, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', paddingHorizontal: spacing.lg, ...shadow.card }, primaryText: { ...type.cardTitle, color: '#fff' }, buttonIcon: { marginLeft: 8 }, disabled: { opacity: 0.55 }, pressed: { opacity: 0.82 },
  iconButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, backgroundColor: colors.surfaceMuted }, iconButtonDark: { backgroundColor: 'rgba(255,255,255,0.14)' }, badge: { position: 'absolute', top: -2, right: -2, minWidth: 17, height: 17, borderRadius: radius.pill, backgroundColor: colors.danger, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 }, badgeText: { color: '#fff', fontSize: 9, fontWeight: '700' },
  status: { borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 5, alignSelf: 'flex-start' }, statusText: { ...type.caption, fontWeight: '700' }, sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.md }, sectionTitle: { ...type.heading, color: colors.ink }, sectionAction: { ...type.label, color: colors.brand },
  empty: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, paddingVertical: 52 }, emptyIcon: { width: 64, height: 64, borderRadius: radius.pill, backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center', marginBottom: 16 }, emptyTitle: { ...type.heading, color: colors.ink, textAlign: 'center' }, emptyDescription: { ...type.body, color: colors.muted, textAlign: 'center', marginTop: 6 }, emptyAction: { marginTop: 20, alignSelf: 'stretch' }, divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
});
