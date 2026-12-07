import 'server-only';

import prisma from '@/lib/prisma';

export type AiProviderType = 'gemini' | 'openai_compat' | 'typhoon';

export type AiSettings = {
  slipVerifyEnabled: boolean;
  aiProvider: AiProviderType;
  recipientName: string;
  recipientAccountSuffix: string;
  geminiApiKey: string;
  geminiModel: string;
  visionBaseUrl: string;
  visionModelId: string;
  visionApiKey: string;
  typhoonConfigured?: boolean;
};

const AI_SETTING_KEYS = [
  'slip_verify_enabled',
  'ai_provider',
  'ai_recipient_name',
  'ai_recipient_account_suffix',
  'gemini_api_key',
  'gemini_model',
  'vision_base_url',
  'vision_model_id',
  'vision_api_key',
] as const;

export const AI_DEFAULTS: AiSettings = {
  slipVerifyEnabled: true,
  aiProvider: 'gemini',
  recipientName: 'ฑีภากรณ์ สำเภา',
  recipientAccountSuffix: '1991',
  geminiApiKey: '',
  geminiModel: 'gemini-2.5-flash',
  visionBaseUrl: 'http://10.10.10.75:11434/v1',
  visionModelId: 'qwen2.5vl:7b',
  visionApiKey: '',
};

export async function getServerAiSettings(): Promise<AiSettings> {
  const rows = await prisma.siteSetting.findMany({ where: { key: { in: [...AI_SETTING_KEYS] } } });
  const map = Object.fromEntries(rows.map(row => [row.key, row.value]));

  const rawProvider = map.ai_provider;
  const aiProvider: AiProviderType =
    rawProvider === 'gemini' || rawProvider === 'openai_compat' || rawProvider === 'typhoon'
      ? rawProvider
      : AI_DEFAULTS.aiProvider;

  return {
    slipVerifyEnabled: map.slip_verify_enabled !== undefined ? map.slip_verify_enabled === 'true' : AI_DEFAULTS.slipVerifyEnabled,
    aiProvider,
    recipientName: map.ai_recipient_name || AI_DEFAULTS.recipientName,
    recipientAccountSuffix: map.ai_recipient_account_suffix || AI_DEFAULTS.recipientAccountSuffix,
    geminiApiKey: map.gemini_api_key || process.env.GEMINI_API_KEY || AI_DEFAULTS.geminiApiKey,
    geminiModel: map.gemini_model || AI_DEFAULTS.geminiModel,
    visionBaseUrl: map.vision_base_url || AI_DEFAULTS.visionBaseUrl,
    visionModelId: map.vision_model_id || AI_DEFAULTS.visionModelId,
    visionApiKey: map.vision_api_key || AI_DEFAULTS.visionApiKey,
    typhoonConfigured: Boolean(process.env.TYPHOON_API_KEY),
  };
}
