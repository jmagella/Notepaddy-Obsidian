import { GoogleGenAI } from '@google/genai';
import { safeGetItem } from '../utils/storage';

let ai: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  if (!ai) {
    const apiKey = typeof window !== 'undefined' ? safeGetItem('gemini_api_key') || '' : '';
    if (!apiKey.trim()) {
      throw new Error('Gemini API key is not set. Add your key in Settings → AI & API.');
    }
    ai = new GoogleGenAI({ apiKey: apiKey.trim() });
  }
  return ai;
}

export function resetAiClient() {
  ai = null;
}

export async function correctText(text: string): Promise<string> {
  const client = getAiClient();
  const response = await client.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: {
      parts: [
        {
          text: `Correct the spelling and grammar of the following text while maintaining the user's original intent. Return ONLY the corrected text. Do not add any explanations or markdown formatting unless it was in the original text.\n\nText to correct:\n${text}`,
        },
      ],
    },
  });

  return response.text || text;
}

export async function extractTextFromImage(base64Image: string, mimeType: string): Promise<string> {
  const client = getAiClient();
  const response = await client.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: {
      parts: [
        {
          inlineData: {
            data: base64Image,
            mimeType,
          },
        },
        {
          text: 'Extract all the text from this image. Return ONLY the extracted text, exactly as it appears. If there is no text, return an empty string.',
        },
      ],
    },
  });

  return response.text || '';
}
