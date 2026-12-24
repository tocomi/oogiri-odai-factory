import { NextResponse } from 'next/server'
import { generateOdaiWithClaude } from '@/lib/claude'
import { createGenerationHandler } from '@/lib/generation-route'

export const POST = createGenerationHandler(generateOdaiWithClaude)

export async function GET() {
  return NextResponse.json(
    { message: 'Claude API endpoint - Use POST method' },
    { status: 405 },
  )
}
