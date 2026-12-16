import startupDeskImg from '../assets/images/studio_startup_desk_1796968583026.jpg';
import cloudKitchenImg from '../assets/images/studio_cloud_kitchen_1796968582321.jpg';
import cafePosImg from '../assets/images/studio_cafe_pos_1796968583437.jpg';
import d2cPackagingImg from '../assets/images/studio_d2c_packaging_1796968583977.jpg';
import creatorRigImg from '../assets/images/studio_creator_rig_1796968582584.jpg';
import growthProfitImg from '../assets/images/studio_growth_profit_1796968583339.jpg';
import type { PhotoKey } from '../types/studio';

export interface StudioPhotoOption {
  key: Exclude<PhotoKey, 'custom'>;
  label: string;
  src: string;
}

export const STUDIO_PHOTOS: StudioPhotoOption[] = [
  { key: 'startup-desk', label: 'Startup Desk', src: startupDeskImg },
  { key: 'cloud-kitchen', label: 'Cloud Kitchen', src: cloudKitchenImg },
  { key: 'cafe-pos', label: 'Cafe POS Counter', src: cafePosImg },
  { key: 'd2c-packaging', label: 'D2C Packaging', src: d2cPackagingImg },
  { key: 'creator-rig', label: 'Video Creator Rig', src: creatorRigImg },
  { key: 'growth-profit', label: 'Growth & Profit', src: growthProfitImg },
];

export const STUDIO_PHOTO_MAP: Record<Exclude<PhotoKey, 'custom'>, string> = {
  'startup-desk': startupDeskImg,
  'cloud-kitchen': cloudKitchenImg,
  'cafe-pos': cafePosImg,
  'd2c-packaging': d2cPackagingImg,
  'creator-rig': creatorRigImg,
  'growth-profit': growthProfitImg,
};

export function resolveSlidePhotoSrc(photoKey: PhotoKey, customPhotoUrl?: string): string {
  if (photoKey === 'custom' && customPhotoUrl) {
    return customPhotoUrl;
  }
  if (photoKey !== 'custom' && STUDIO_PHOTO_MAP[photoKey]) {
    return STUDIO_PHOTO_MAP[photoKey];
  }
  return startupDeskImg;
}
