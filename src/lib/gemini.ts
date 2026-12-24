import { GoogleGenAI } from '@google/genai'
import type { Category, OdaiResponse } from '@/types'
import { persistGeneratedOdais } from './db'
import { buildPrompt, parseOdaiResponse } from './prompts'

const GEMINI_MODEL = 'gemini-3.5-flash-lite'

export async function generateOdaiWithGemini(
  category?: Category,
  count: number = 5,
  customPrompt?: string,
): Promise<OdaiResponse> {
  try {
    const apiKey = process.env.GEMINI_API_KEY

    if (!apiKey) {
      return {
        success: false,
        error: 'GEMINI_API_KEY is not configured',
      }
    }

    const ai = new GoogleGenAI({ apiKey })

    const { prompt, techniqueVariant, presentedTechniques } = buildPrompt({
      category,
      count,
      customPrompt,
    })

    const { text: content, usageMetadata } = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        temperature: 1.0,
        maxOutputTokens: 2000,
      },
    })

    if (!content) {
      return {
        success: false,
        error: 'No content received from Gemini',
      }
    }

    const parsed = parseOdaiResponse(content)

    if (parsed.length === 0) {
      return {
        success: false,
        error: 'Failed to parse Gemini response',
      }
    }

    const odais = await persistGeneratedOdais({
      parsed,
      provider: 'gemini',
      model: GEMINI_MODEL,
      category,
      keyword: customPrompt,
      promptText: prompt,
      techniqueVariant,
      presentedTechniques,
      tokens: usageMetadata?.totalTokenCount,
    })

    return {
      success: true,
      data: {
        odais,
        source: 'gemini',
        model: GEMINI_MODEL,
        tokens: usageMetadata?.totalTokenCount,
      },
    }
  } catch (error) {
    console.error('Gemini API error:', error)

    if (error instanceof Error) {
      if (
        error.message.includes('rate limit') ||
        error.message.includes('quota')
      ) {
        return {
          success: false,
          error: 'API_RATE_LIMIT',
        }
      }

      if (error.message.includes('API key')) {
        return {
          success: false,
          error: 'Invalid API key',
        }
      }

      if (
        error.message.includes('NOT_FOUND') ||
        error.message.includes('no longer available')
      ) {
        return {
          success: false,
          error:
            'Gemini model is not available. Update GEMINI_MODEL in src/lib/gemini.ts.',
        }
      }

      return {
        success: false,
        error: `Gemini API error: ${error.message}`,
      }
    }

    return {
      success: false,
      error: 'Unknown Gemini API error',
    }
  }
}
