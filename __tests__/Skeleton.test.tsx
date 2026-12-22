import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {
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
} from '../src/components/ui/Skeleton';

(globalThis as Record<string, any>).IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('react-native-svg', () => {
  const ReactLib = require('react');
  return {
    __esModule: true,
    default: ({ children, ...props }: { children?: React.ReactNode; [key: string]: any }) =>
      ReactLib.createElement('Svg', props, children),
    Svg: ({ children, ...props }: { children?: React.ReactNode; [key: string]: any }) =>
      ReactLib.createElement('Svg', props, children),
    Defs: ({ children, ...props }: { children?: React.ReactNode; [key: string]: any }) =>
      ReactLib.createElement('Defs', props, children),
    LinearGradient: ({ children, ...props }: { children?: React.ReactNode; [key: string]: any }) =>
      ReactLib.createElement('LinearGradient', props, children),
    Stop: (props: Record<string, any>) => ReactLib.createElement('Stop', props),
    Rect: (props: Record<string, any>) => ReactLib.createElement('Rect', props),
  };
});

describe('Skeleton and Shimmer components', () => {
  test('renders ShimmerBox and ShimmerTextLine in light and dark modes', async () => {
    let light: ReactTestRenderer.ReactTestRenderer | undefined;
    let dark: ReactTestRenderer.ReactTestRenderer | undefined;

    await ReactTestRenderer.act(async () => {
      light = ReactTestRenderer.create(
        <>
          <ShimmerBox width={120} height={80} borderRadius={12} isDarkMode={false} />
          <ShimmerTextLine width="75%" height={12} isDarkMode={false} />
        </>,
      );
      dark = ReactTestRenderer.create(
        <>
          <ShimmerBox width="100%" aspectRatio={1} isDarkMode={true} />
          <ShimmerTextLine width={90} height={14} isDarkMode={true} />
        </>,
      );
    });

    expect(light?.toJSON()).toBeTruthy();
    expect(dark?.toJSON()).toBeTruthy();
  });

  test('renders all screen-level composite skeletons cleanly', async () => {
    let tree: ReactTestRenderer.ReactTestRenderer | undefined;

    await ReactTestRenderer.act(async () => {
      tree = ReactTestRenderer.create(
        <>
          <ShopSidebarSkeleton isDarkMode={true} />
          <OffersCarouselSkeleton isDarkMode={true} />
          <HomeProductGridSkeleton isDarkMode={true} />
          <FoodMenuSkeleton isDarkMode={true} />
          <CategoryGridSkeleton isDarkMode={true} />
          <LegacyHomeSkeleton isDarkMode={false} />
          <ShopProductsSkeleton cardWidth={160} />
          <ProductDetailsSkeleton isDarkMode={false} />
          <ProductOffersSkeleton isDarkMode={false} />
          <CartSkeleton />
          <OrdersSkeleton />
          <TrackOrderSkeleton isDarkMode={true} />
          <InlineListSkeleton isDarkMode={true} />
        </>,
      );
    });

    expect(tree?.toJSON()).toBeTruthy();
  });
});
