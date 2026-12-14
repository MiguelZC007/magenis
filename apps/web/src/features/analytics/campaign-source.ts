import type { AnalyticsSource } from '@magenis/api-contract';

export function campaignSource(value: string | null | undefined): AnalyticsSource | undefined {
  const campaign = value?.toLowerCase();
  if (!campaign) return undefined;
  if (campaign === 'fb' || campaign === 'facebook') return 'facebook';
  if (campaign === 'ig' || campaign === 'instagram') return 'instagram';
  if (campaign === 'wa' || campaign === 'whatsapp') return 'whatsapp';
  return campaign === 'google' ? 'google' : 'other';
}
