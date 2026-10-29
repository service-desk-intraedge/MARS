import { generateLLMCompletion } from './llmClient.js'

async function test() {
  console.log('Testing Gemini API with model:', process.env.LLM_MODEL)
  try {
    const res = await generateLLMCompletion({
      systemPrompt: 'You are a test assistant.',
      userPrompt: 'Output a JSON object with keys "connected" (boolean) and "message" (string).',
      jsonMode: true,
    })
    console.log('SUCCESS! Gemini response:', JSON.stringify(res, null, 2))
  } catch (err) {
    console.error('ERROR:', err)
  }
}

test()
