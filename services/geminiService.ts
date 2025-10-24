
import { GoogleGenAI, Type } from "@google/genai";
import { SheetData } from '../types';

const API_KEY = process.env.API_KEY;

if (!API_KEY) {
  throw new Error("API_KEY environment variable not set");
}

const ai = new GoogleGenAI({ apiKey: API_KEY });

function formatDataForPrompt(masterRecord: string[], detailData: SheetData): string {
  let prompt = `마스터 레코드 (관리원부) 정보:\n- ${masterRecord.join(', ')}\n\n`;
  prompt += `연결된 디테일 레코드 (관리비청구) 목록:\n`;
  if (detailData.length === 0) {
    prompt += `- 해당 없음\n`;
  } else {
    // 디테일 데이터에 헤더가 있다고 가정하고 마크다운 테이블을 생성합니다.
    const headers = ["항목1", "항목2", "항목3", "연결필드", "금액", "비고"]; // 예시 헤더
    prompt += `| ${headers.slice(0, detailData[0].length).join(' | ')} |\n`;
    prompt += `| ${headers.slice(0, detailData[0].length).map(() => '---').join(' | ')} |\n`;
    detailData.forEach(row => {
      prompt += `| ${row.join(' | ')} |\n`;
    });
  }
  return prompt;
}

export async function analyzeFeeData(masterRecord: string[], detailData: SheetData): Promise<string> {
  try {
    const dataForPrompt = formatDataForPrompt(masterRecord, detailData);
    const fullPrompt = `
      당신은 건물 관리비 분석 전문가입니다. 주어진 데이터를 바탕으로 일반인도 이해하기 쉽게 분석 보고서를 작성해주세요.

      분석할 데이터:
      ${dataForPrompt}

      요청사항:
      1. 선택된 마스터 레코드(예: ${masterRecord[0]}호)에 대한 관리비 청구 내역을 요약해주세요.
      2. 청구된 총액을 계산하여 명시해주세요. (금액이 포함된 열을 찾아 계산)
      3. 다른 항목에 비해 유난히 높거나 낮은 금액 등 특이사항이 있다면 강조해서 설명해주세요.
      4. 전체 내용을 바탕으로 간결한 최종 분석 의견을 제시해주세요.
      5. 응답은 한국어 마크다운 형식으로, 명확하고 구조적으로 작성해주세요.
    `;
    
    const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: fullPrompt
    });

    return response.text;
  } catch (error) {
    console.error("Gemini API Error:", error);
    return "AI 분석 중 오류가 발생했습니다. API 키 또는 네트워크 연결을 확인해주세요.";
  }
}

export async function askAi(prompt: string): Promise<string> {
  if (!prompt) {
    throw new Error("Prompt cannot be empty.");
  }
  try {
    const fullPrompt = `
      당신은 오피스텔 관리 전문가입니다. 다음 질문에 대해 명확하고 친절하게 답변해주세요.
      전문 용어는 가급적 쉽게 풀어서 설명하고, 답변은 한국어 마크다운 형식으로 구조화해주세요.

      질문:
      ${prompt}
    `;

    const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: fullPrompt
    });

    return response.text;
  } catch (error) {
    console.error("Gemini API Error in askAi:", error);
    // Let the component handle the error message display
    throw new Error("AI와 통신하는 중 오류가 발생했습니다. 잠시 후 다시 시도해주세요.");
  }
}

export interface MeterReading {
  unitNumber: string;
  meterNumber: string;
  reading: number;
}

/**
 * Performs OCR on an image to extract all text.
 * @param imageBase64 The base64 encoded image data.
 * @param mimeType The MIME type of the image.
 * @returns A promise that resolves to the extracted text as a single string.
 */
export async function extractTextFromImage(imageBase64: string, mimeType: string): Promise<string> {
  try {
    const imagePart = {
      inlineData: {
        mimeType,
        data: imageBase64,
      },
    };
    const textPart = {
      text: "이미지에서 보이는 모든 글자, 숫자, 기호를 순서대로 정확하게 추출해줘. 어떤 문자도 빠뜨리지 말고 그대로 알려줘.",
    };

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: { parts: [imagePart, textPart] },
    });

    return response.text;
  } catch (error) {
    console.error("Gemini API Error in extractTextFromImage:", error);
    // Re-throw other errors to be caught by the component
    throw error;
  }
}

/**
 * Analyzes extracted text to find meter reading information.
 * @param extractedText The text extracted from a meter image.
 * @returns A promise that resolves to the structured meter reading data.
 */
export async function analyzeMeterText(extractedText: string): Promise<MeterReading> {
  try {
    const fullPrompt = `다음 텍스트는 전기 계량기에서 추출된 문자입니다. 이 텍스트에서 호실 번호(unitNumber), 계량기 번호(meterNumber), 그리고 계량기 검침 값(reading)을 찾아서 JSON 형식으로 반환해줘. 검침 값은 소수점을 포함한 숫자여야 해.\n\n--- 텍스트 시작 ---\n${extractedText}\n--- 텍스트 끝 ---`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: fullPrompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            unitNumber: { type: Type.STRING, description: "호실 또는 세대 번호." },
            meterNumber: { type: Type.STRING, description: "계량기 고유 번호." },
            reading: { type: Type.NUMBER, description: "소수점을 포함한 현재 계량기 값." },
          },
          required: ["unitNumber", "meterNumber", "reading"],
        },
      },
    });

    const jsonString = response.text.trim();
    const result = JSON.parse(jsonString);
    
    // Basic validation
    if (typeof result.reading !== 'number' || typeof result.meterNumber !== 'string' || typeof result.unitNumber !== 'string' ) {
        throw new Error("분석 결과에서 유효한 데이터를 찾을 수 없습니다.");
    }

    return result as MeterReading;

  } catch (error) {
    console.error("Gemini API Error in analyzeMeterText:", error);
    if (error instanceof SyntaxError) {
      return Promise.reject(new Error("AI 모델이 텍스트에서 유효한 JSON 형식을 추출하지 못했습니다."));
    }
    // Re-throw other errors to be caught by the component
    throw error;
  }
}