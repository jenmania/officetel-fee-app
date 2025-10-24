import React, { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import { extractTextFromImage, analyzeMeterText, MeterReading as MeterReadingResult } from '../services/geminiService';
import DataTable from './DataTable';
import { UploadIcon, SparklesIcon, LoadingIcon } from '../constants';
import { getApiErrorMessage } from '../services/apiService';
import { SheetData } from '../types';

interface MeterReading extends MeterReadingResult {
  date: string;
}

// --- Local SVG Icons for Camera UI ---
const CameraIcon = ({ className = "h-8 w-8" }: { className?: string }) => (
    <svg xmlns="http://www.w3.org/2000/svg" className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2-2V9z" />
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
    </svg>
);
const RetakeIcon = ({ className = "h-6 w-6" }: { className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
    <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h5M7 9a7 7 0 11-2.23 4.86" />
  </svg>
);


const fileToBase64 = (file: File): Promise<{ base64: string; mimeType: string }> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => {
      const result = reader.result;
      // 1. Check if the result is a string.
      if (typeof result !== 'string') {
        return reject(new Error("파일을 읽지 못했습니다. 결과가 문자열이 아닙니다."));
      }
      // 2. Find the comma that separates the metadata from the base64 data.
      const commaIndex = result.indexOf(',');
      if (commaIndex === -1) {
        return reject(new Error("파일을 base64로 변환하는데 실패했습니다: 유효하지 않은 데이터 URL 형식입니다."));
      }
      // 3. Extract the base64 part. It can be an empty string for an empty file.
      const base64String = result.substring(commaIndex + 1);
      resolve({ base64: base64String, mimeType: file.type });
    };
    reader.onerror = (error) => reject(error);
  });


export default function ElectricityMeterView() {
  const [image, setImage] = useState<{url: string, base64: string, mimeType: string} | null>(null);
  const [ocrResult, setOcrResult] = useState<string | null>(null);
  const [readings, setReadings] = useState<MeterReading[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState<'ocr' | 'analysis' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null);

  const [isMobile, setIsMobile] = useState(false);
  const imageUrlRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const checkIsMobile = () => setIsMobile(window.innerWidth <= 768);
    checkIsMobile();
    window.addEventListener('resize', checkIsMobile);
    
    return () => {
        if (imageUrlRef.current) {
            URL.revokeObjectURL(imageUrlRef.current);
        }
        window.removeEventListener('resize', checkIsMobile);
    }
  }, []);

  const handleImageUpload = useCallback(async (file: File) => {
    if (!file.type.startsWith('image/')) {
        setError("이미지 파일만 업로드할 수 있습니다 (예: JPG, PNG).");
        return;
    }
    setError(null);
    setOcrResult(null); // 새 이미지가 업로드되면 OCR 결과 초기화
    try {
      if (imageUrlRef.current) {
        URL.revokeObjectURL(imageUrlRef.current);
      }
      const newUrl = URL.createObjectURL(file);
      imageUrlRef.current = newUrl;

      const { base64, mimeType } = await fileToBase64(file);
      setImage({ url: newUrl, base64, mimeType });
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  }, []);
  
  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
        handleImageUpload(file);
    }
    event.target.value = ''; 
  };
  
  const handleDrop = useCallback((event: React.DragEvent<HTMLLabelElement>) => {
      event.preventDefault();
      event.stopPropagation();
      const file = event.dataTransfer.files?.[0];
      if (file) handleImageUpload(file);
  }, [handleImageUpload]);

  const handleDragOver = (event: React.DragEvent<HTMLLabelElement>) => {
      event.preventDefault();
      event.stopPropagation();
  };

  const resetForNewReading = () => {
    setImage(null);
    setOcrResult(null);
    setError(null);
    if(fileInputRef.current) fileInputRef.current.value = "";
    if (imageUrlRef.current) {
      URL.revokeObjectURL(imageUrlRef.current);
      imageUrlRef.current = null;
    }
  };

  const handleOcr = async () => {
    if (!image) return;
    setIsLoading(true);
    setLoadingStep('ocr');
    setError(null);
    try {
      const result = await extractTextFromImage(image.base64, image.mimeType);
      setOcrResult(result);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setIsLoading(false);
      setLoadingStep(null);
    }
  };

  const handleStructuredAnalysis = async () => {
    if (!ocrResult) return;
    setIsLoading(true);
    setLoadingStep('analysis');
    setError(null);
    try {
      const result = await analyzeMeterText(ocrResult);
      if (!result || typeof result.reading !== 'number' || typeof result.meterNumber !== 'string' || typeof result.unitNumber !== 'string') {
        throw new Error("AI 분석 결과에서 유효한 데이터를 찾을 수 없습니다. 추출된 문자를 수정하거나 다른 사진으로 시도해주세요.");
      }
      const newReading: MeterReading = {
          ...result,
          date: new Date().toISOString().slice(0, 10)
      };
      setReadings(prev => [newReading, ...prev]);
      resetForNewReading();
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setIsLoading(false);
      setLoadingStep(null);
    }
  };

  const tableData: SheetData = useMemo(() => [
      ['측정일', '호실', '계량기 번호', '검침 값 (kWh)'],
      ...readings.map(r => [r.date, r.unitNumber, r.meterNumber, String(r.reading)])
  ], [readings]);

  return (
    <>
      <div className="space-y-6">
          <section className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-lg">
              <h2 className="text-2xl font-bold mb-1 text-gray-900 dark:text-gray-100">전기 계량기 검침</h2>
              <p className="text-gray-600 dark:text-gray-400">
                  AI를 사용하여 계량기 사진에서 자동으로 검침 데이터를 추출합니다.
              </p>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-lg space-y-4">
                  <div>
                    <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200">1. 이미지 {isMobile ? '촬영' : '업로드'}</h3>
                     {isMobile ? (
                      <div className="w-full mt-2 h-48 flex flex-col items-center justify-center bg-gray-100 dark:bg-gray-700 rounded-md overflow-hidden">
                          <input
                              id="mobile-camera-input"
                              ref={fileInputRef}
                              type="file"
                              accept="image/*"
                              capture="environment"
                              className="hidden"
                              onChange={handleFileChange}
                          />
                        {image ? (
                          <div className="relative w-full h-full">
                            <img src={image.url} alt="촬영된 계량기" className="w-full h-full object-contain" />
                            <label htmlFor="mobile-camera-input" className="absolute top-2 right-2 p-2 bg-black bg-opacity-60 text-white rounded-full hover:bg-opacity-75 cursor-pointer" aria-label="다른 사진 촬영">
                              <RetakeIcon />
                            </label>
                          </div>
                        ) : (
                          <label htmlFor="mobile-camera-input" className="flex flex-col items-center justify-center text-gray-600 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors h-full w-full cursor-pointer">
                            <CameraIcon />
                            <span className="mt-2 font-semibold">계량기 사진 찍기</span>
                          </label>
                        )}
                      </div>
                    ) : (
                      <label
                          htmlFor="meter-image-upload" onDrop={handleDrop} onDragOver={handleDragOver}
                          className={`mt-2 flex flex-col items-center justify-center w-full h-48 px-4 transition bg-white dark:bg-gray-700 border-2 border-gray-300 dark:border-gray-600 border-dashed rounded-md appearance-none ${!isLoading ? 'cursor-pointer hover:border-blue-400 dark:hover:border-blue-500' : 'cursor-wait'}`}
                      >
                          {image ? <img src={image.url} alt="업로드된 계량기" className="max-h-full max-w-full object-contain rounded-md" />
                          : <span className="flex items-center space-x-2"><UploadIcon /><span className="font-medium text-gray-600 dark:text-gray-300">여기에 이미지 파일을 드래그하거나 클릭하여 업로드</span></span>}
                          <input id="meter-image-upload" type="file" accept="image/*" className="hidden" onChange={handleFileChange} disabled={isLoading} />
                      </label>
                    )}
                  </div>
                  
                  {image && !ocrResult && (
                    <button
                        onClick={handleOcr}
                        disabled={isLoading}
                        className="w-full flex items-center justify-center px-4 py-3 text-white font-semibold bg-blue-600 rounded-md transition-colors hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:bg-gray-400 disabled:cursor-not-allowed disabled:dark:bg-gray-600"
                    >
                      {/* FIX: Updated LoadingIcon usage to be a component call. */}
                      {isLoading && loadingStep === 'ocr' ? (
                        <><LoadingIcon /> <span>문자 추출 중...</span></>
                      ) : (
                        <><SparklesIcon /> <span className="ml-2">2. 이미지에서 문자 추출</span></>
                      )}
                    </button>
                  )}

                  {ocrResult !== null && (
                    <div className="pt-4 border-t border-gray-200 dark:border-gray-700 space-y-4">
                        <div>
                          <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200">3. 추출된 문자 확인 및 수정</h3>
                          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">AI가 추출한 문자입니다. 잘못된 부분이 있다면 직접 수정해주세요.</p>
                          <textarea
                              value={ocrResult}
                              onChange={(e) => setOcrResult(e.target.value)}
                              rows={6}
                              className="w-full mt-2 p-2 border rounded-md bg-gray-50 dark:bg-gray-700 border-gray-300 dark:border-gray-600 focus:ring-blue-500 focus:border-blue-500"
                              disabled={isLoading}
                              aria-label="Extracted OCR Text"
                          />
                        </div>
                        <button
                          onClick={handleStructuredAnalysis}
                          disabled={!ocrResult || isLoading}
                          className="w-full flex items-center justify-center px-4 py-3 text-white font-semibold bg-green-600 rounded-md transition-colors hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500 disabled:bg-gray-400 disabled:cursor-not-allowed disabled:dark:bg-gray-600"
                        >
                          {/* FIX: Updated LoadingIcon usage to be a component call. */}
                          {isLoading && loadingStep === 'analysis' ? (
                            <><LoadingIcon /> <span>데이터 분석 중...</span></>
                          ) : (
                            <><SparklesIcon /> <span className="ml-2">4. 최종 데이터 분석</span></>
                          )}
                        </button>
                    </div>
                  )}

                   {error && <p className="text-red-500 text-sm text-center mt-2">{error}</p>}
              </div>
              <div className="bg-white dark:bg-gray-800 rounded-lg shadow-lg flex flex-col min-h-[350px]">
                   <DataTable
                      title="검침 기록"
                      data={tableData}
                      onRowClick={setSelectedRowIndex}
                      selectedRowIndex={selectedRowIndex}
                      emptyMessage="분석된 데이터가 없습니다. 이미지를 업로드/촬영하고 분석을 실행해주세요."
                      headerRowIndex={0}
                  />
              </div>
          </div>
      </div>
    </>
  );
}