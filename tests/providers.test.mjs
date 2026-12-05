import assert from 'node:assert/strict'
import test from 'node:test'
import { createServer } from 'vite'

test('official GPT and Gemini use their image generation protocols', async () => {
  const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' })
  const originalFetch = globalThis.fetch
  try {
    const { generateCharacterImage, testProviderConnection } = await server.ssrLoadModule('/src/services/aiGenerator.ts')
    const image = 'data:image/png;base64,iVBORw0KGgo='
    const recipe = { portrait: null, costume: null, pose: null, extraImages: [{ id: 'ref', name: 'reference', url: image }] }
    const providers = {
      gpt: { baseUrl: 'https://api.openai.com/v1', apiKey: 'test-key', model: 'gpt-image-2.5', customModel: '' },
      gemini: { baseUrl: 'https://generativelanguage.googleapis.com', apiKey: 'test-key', model: 'gemini-2.5-flash-image', customModel: '' },
    }
    const baseConfig = {
      imagePassMode: 'url', sendStitchedSheet: false, useProxy: true, providers,
      gptParams: { endpointMode: 'images_edits_json', size: '1024x1536', quality: 'high', inputFidelity: 'high', background: 'auto', outputFormat: 'jpeg', moderation: 'auto' },
      geminiParams: { endpointMode: 'openai_chat', aspectRatio: '3:4', imageSize: '2K' },
    }
    let request
    globalThis.fetch = async (url, options) => {
      request = { url, options }
      return new Response(JSON.stringify({ data: [{ b64_json: '/9j/2Q==' }] }), { status: 200, headers: { 'content-type': 'application/json' } })
    }
    const gpt = await generateCharacterImage({ recipe, prompt: '人像与宠物', config: { ...baseConfig, activeProvider: 'gpt' } })
    assert.equal(gpt.modelUsed, 'gpt-image-2.5-sunburst')
    assert.match(gpt.imageUrl, /^data:image\/jpeg;base64,/)
    assert.equal(request.url, '/api/proxy')
    assert.equal(request.options.headers.get('x-target-url'), 'https://api.openai.com/v1/images/edits')
    assert.equal(request.options.body.get('model'), 'gpt-image-2.5-sunburst')
    assert.equal(request.options.body.get('input_fidelity'), null)
    assert.equal(request.options.body.getAll('image[]').length, 1)

    globalThis.fetch = async (url, options) => {
      request = { url, options }
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/png', data: 'iVBORw0KGgo=' } }] } }] }), { status: 200, headers: { 'content-type': 'application/json' } })
    }
    const gemini = await generateCharacterImage({ recipe, prompt: '人像与宠物', config: { ...baseConfig, activeProvider: 'gemini' } })
    assert.match(gemini.imageUrl, /^data:image\/png;base64,/)
    assert.equal(request.options.headers.get('x-target-url'), 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent')
    assert.equal(request.options.headers.get('x-goog-api-key'), 'test-key')
    assert.equal(JSON.parse(request.options.body).contents[0].parts[0].inlineData.mimeType, 'image/png')

    globalThis.fetch = async (url, options) => {
      request = { url, options }
      return new Response(JSON.stringify({ data: [] }), { status: 200, headers: { 'content-type': 'application/json' } })
    }
    await testProviderConnection('gpt', { ...baseConfig, activeProvider: 'gpt' })
    assert.equal(request.options.headers.get('x-target-url'), 'https://api.openai.com/v1/models')
    globalThis.fetch = async (url, options) => {
      request = { url, options }
      return new Response(JSON.stringify({ models: [] }), { status: 200, headers: { 'content-type': 'application/json' } })
    }
    await testProviderConnection('gemini', { ...baseConfig, activeProvider: 'gemini' })
    assert.equal(request.options.headers.get('x-target-url'), 'https://generativelanguage.googleapis.com/v1beta/models')
    assert.equal(request.options.headers.get('x-goog-api-key'), 'test-key')
  } finally {
    globalThis.fetch = originalFetch
    await server.close()
  }
})
