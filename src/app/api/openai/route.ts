import { NextResponse } from 'next/server'
import { createGenerationHandler } from '@/lib/generation-route'
import { generateOdaiWithOpenAI } from '@/lib/openai'

export const POST = createGenerationHandler(generateOdaiWithOpenAI)

export async function GET() {
  return NextResponse.json(
    { message: 'OpenAI API endpoint - Use POST method' },
    { status: 405 },
  )
}
