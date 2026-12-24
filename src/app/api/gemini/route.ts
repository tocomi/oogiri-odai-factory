import { NextResponse } from 'next/server'
import { generateOdaiWithGemini } from '@/lib/gemini'
import { createGenerationHandler } from '@/lib/generation-route'

export const POST = createGenerationHandler(generateOdaiWithGemini)

export async function GET() {
  return NextResponse.json(
    { message: 'Gemini API endpoint - Use POST method' },
    { status: 405 },
  )
}
