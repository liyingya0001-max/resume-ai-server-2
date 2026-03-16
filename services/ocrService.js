/**
 * OCR Service
 *
 * This service handles OCR (Optical Character Recognition) for images.
 * Uses OpenAI's GPT-4o with vision capabilities to extract text from images.
 */

const axios = require('axios');

const LLM_API_URL = process.env.LLM_API_URL || 'https://openrouter.ai/api/v1/chat/completions';
const LLM_API_KEY = process.env.LLM_API_KEY;
const MODEL = process.env.LLM_MODEL || 'openai/gpt-4o';

/**
 * Extract text from an image using OpenAI Vision API
 * @param {Buffer} imageBuffer - The image buffer
 * @param {string} mimeType - The MIME type of the image
 * @returns {Promise<string>} - Extracted text
 */
async function extractTextFromImage(imageBuffer, mimeType) {
  try {
    if (!LLM_API_KEY) {
      throw new Error('LLM API key not configured');
    }

    // Convert buffer to base64
    const base64Image = imageBuffer.toString('base64');

    // Determine the correct mime type for the API
    const imageMimeType = mimeType.startsWith('image/') ? mimeType : `image/${mimeType.split('/').pop()}`;

    const messages = [
      {
        role: 'system',
        content: 'You are an expert OCR system. Extract ALL text from the image exactly as it appears. Do not summarize or rephrase. Include all formatting, bullet points, and line breaks.'
      },
      {
        role: 'user',
        content: [
          {
            type: 'text',
            text: 'Extract all text from this image (job description or resume). Return the exact text content.'
          },
          {
            type: 'image_url',
            image_url: {
              url: `data:${imageMimeType};base64,${base64Image}`
            }
          }
        ]
      }
    ];

    const isOpenRouter = LLM_API_URL.includes('openrouter.ai');
    const headers = {
      'Authorization': `Bearer ${LLM_API_KEY}`,
      'Content-Type': 'application/json'
    };

    if (isOpenRouter) {
      headers['HTTP-Referer'] = process.env.FRONTEND_URL || 'http://localhost:3000';
      headers['X-Title'] = 'AI Resume Optimizer';
    }

    // Note: Some models may not support vision. We'll use a different approach if needed.
    const requestBody = {
      model: MODEL,
      messages: messages,
      temperature: 0.3,
      max_tokens: 4000
    };

    const response = await axios.post(LLM_API_URL, requestBody, {
      headers: headers,
      timeout: 90000
    });

    if (!response.data.choices || !response.data.choices[0]) {
      throw new Error('Invalid API response');
    }

    return response.data.choices[0].message.content;

  } catch (error) {
    console.error('OCR Error:', error.message);
    if (error.response) {
      console.error('API Response:', error.response.data);
    }
    throw new Error(`OCR failed: ${error.message}`);
  }
}

module.exports = {
  extractTextFromImage
};
