import { createHash } from 'node:crypto'
import { isIP } from 'node:net'
import { NextResponse } from 'next/server'
import {
  CATEGORIES,
  type Category,
  type OdaiRequest,
  type OdaiResponse,
} from '@/types'
import { reserveGenerationRequest } from './db'

type GenerateOdai = (
  category: Category | undefined,
  count: number,
  customPrompt: string | undefined,
) => Promise<OdaiResponse>

const MAX_CUSTOM_PROMPT_LENGTH = 200

/**
 * レート制限のキーに使う送信元 IP を返す。特定できなければ undefined。
 *
 * X-Forwarded-For などはクライアントが自由に偽装できるため、既定では信用しない。
 * Vercel 以外では、プロキシが必ず上書きするヘッダーを CLIENT_IP_HEADER で明示する。
 */
function getClientIp(request: Request): string | undefined {
  const header =
    process.env.VERCEL === '1'
      ? 'x-vercel-forwarded-for'
      : process.env.CLIENT_IP_HEADER?.trim()
  const ip = header ? request.headers.get(header)?.trim() : undefined
  return ip && isIP(ip) ? ip : undefined
}

export function createGenerationHandler(generate: GenerateOdai) {
  return async (request: Request) => {
    const body: OdaiRequest | null = await request.json().catch(() => null)
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json(
        { success: false, error: 'Invalid request' },
        { status: 400 },
      )
    }

    const { category, count = 5, customPrompt } = body
    if (
      !Number.isInteger(count) ||
      count < 1 ||
      count > 10 ||
      (category !== undefined &&
        !CATEGORIES.some(({ id }) => id === category)) ||
      (customPrompt !== undefined &&
        (typeof customPrompt !== 'string' ||
          customPrompt.length > MAX_CUSTOM_PROMPT_LENGTH))
    ) {
      return NextResponse.json(
        { success: false, error: 'Invalid category, count or customPrompt' },
        { status: 400 },
      )
    }

    try {
      // IP を特定できない場合は、制限が外れないよう同じ枠を共有する。
      const ip = getClientIp(request)
      const clientKey = ip
        ? createHash('sha256').update(ip).digest('hex')
        : 'unknown'
      const retryAfter = await reserveGenerationRequest(clientKey)
      if (retryAfter > 0) {
        return NextResponse.json(
          { success: false, error: 'GENERATION_RATE_LIMIT' },
          { status: 429, headers: { 'Retry-After': String(retryAfter) } },
        )
      }

      const result = await generate(category, count, customPrompt)
      if (!result.success) {
        const status =
          result.error === 'API_RATE_LIMIT'
            ? 429
            : result.error === 'API_QUOTA_EXCEEDED'
              ? 402
              : 500
        return NextResponse.json(result, { status })
      }
      return NextResponse.json(result)
    } catch (error) {
      console.error('Generation API error:', error)
      return NextResponse.json(
        { success: false, error: 'Internal server error' },
        { status: 500 },
      )
    }
  }
}
