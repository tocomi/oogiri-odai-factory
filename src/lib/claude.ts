import Anthropic from '@anthropic-ai/sdk'
import type { Category, OdaiResponse } from '@/types'
import { persistGeneratedOdais } from './db'
import { buildPrompt, parseOdaiResponse } from './prompts'

const CLAUDE_MODEL = 'claude-sonnet-5-6'

export async function generateOdaiWithClaude(
  category?: Category,
  count: number = 5,
  customPrompt?: string,
): Promise<OdaiResponse> {
  try {
    const apiKey = process.env.ANTHROPIC_API_KEY
    if (!apiKey) {
      return {
        success: false,
        error: 'ANTHROPIC_API_KEY is not configured',
      }
    }

    // APIキー未設定の環境（Previewなど）でもビルド時のモジュール評価で
    // 落ちないよう、クライアント生成はキー確認後まで遅らせる
    const anthropic = new Anthropic({ apiKey, maxRetries: 0 })

    const { prompt, techniqueVariant, presentedTechniques } = buildPrompt({
      category,
      count,
      customPrompt,
    })

    const request = {
      model: CLAUDE_MODEL,
      // Sonnet 5.6 では推論トークンも上限に含まれる。
      max_tokens: 4096,
      output_config: { effort: 'low' },
      messages: [
        {
          role: 'user',
          content: prompt,
        },
      ],
    } satisfies Anthropic.MessageCreateParamsNonStreaming & {
      output_config: { effort: 'low' }
    }
    const message = await anthropic.messages.create(request)

    const content = message.content
      .filter((block) => block.type === 'text')
      .map((block) => block.text)
      .join('')
    if (!content) {
      return {
        success: false,
        error: 'Unexpected response type from Claude',
      }
    }

    const parsed = parseOdaiResponse(content)

    if (parsed.length === 0) {
      return {
        success: false,
        error: 'Failed to parse Claude response',
      }
    }

    const tokens = message.usage?.input_tokens + message.usage?.output_tokens

    const odais = await persistGeneratedOdais({
      parsed,
      provider: 'claude',
      model: message.model,
      category,
      keyword: customPrompt,
      promptText: prompt,
      techniqueVariant,
      presentedTechniques,
      tokens,
    })

    return {
      success: true,
      data: {
        odais,
        source: 'claude',
        model: message.model,
        tokens,
      },
    }
  } catch (error) {
    console.error('Claude API error:', error)

    if (error instanceof Error) {
      if (error.message.includes('rate limit')) {
        return {
          success: false,
          error: 'API_RATE_LIMIT',
        }
      }

      if (error.message.includes('quota') || error.message.includes('credit')) {
        return {
          success: false,
          error: 'API_QUOTA_EXCEEDED',
        }
      }

      return {
        success: false,
        error: `Claude API error: ${error.message}`,
      }
    }

    return {
      success: false,
      error: 'Unknown Claude API error',
    }
  }
}
