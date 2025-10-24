import React, { useState, useCallback, useEffect } from 'react';
import { SheetData } from '../types';
import { analyzeFeeData } from '../services/geminiService';
import { SparklesIcon, LoadingIcon } from '../constants';

interface GeminiAnalysisProps {
  masterRecord: string[] | null;
  detailData: SheetData | null;
}

const GeminiAnalysis: React.FC<GeminiAnalysisProps> = ({ masterRecord, detailData }) => {
  const [isLoading, setIsLoading] = useState(false);
  const [analysis, setAnalysis] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // 선택 항목이 변경되면 분석 내용을 초기화합니다.
    setAnalysis(null);
    setError(null);
  }, [masterRecord]);

  const handleAnalysis = useCallback(async () => {
    if (!masterRecord || !detailData) return;

    setIsLoading(true);
    setAnalysis(null);
    setError(null);
    try {
      const result = await analyzeFeeData(masterRecord, detailData);
      setAnalysis(result);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setIsLoading(false);
    }
  }, [masterRecord, detailData]);

  const canAnalyze = masterRecord !== null && detailData !== null;

  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg shadow-lg p-6 min-h-[70vh] flex flex-col">
      <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
        {/* FIX: Updated SparklesIcon usage to be a component call, matching its new definition. */}
        <SparklesIcon />
        AI 기반 비용 분석
      </h3>
      <button
        onClick={handleAnalysis}
        disabled={!canAnalyze || isLoading}
        className="w-full mb-4 px-4 py-2 text-white font-semibold bg-blue-600 rounded-md transition-colors
                   hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500
                   disabled:bg-gray-400 disabled:cursor-not-allowed disabled:dark:bg-gray-600"
      >
        {isLoading ? (
          <span className="flex items-center justify-center">
            {/* FIX: Updated LoadingIcon usage to be a component call. */}
            <LoadingIcon />
            분석 중...
          </span>
        ) : '선택된 데이터 분석 실행'}
      </button>

      <div className="flex-grow overflow-y-auto p-4 bg-gray-50 dark:bg-gray-900 rounded-md border border-gray-200 dark:border-gray-700">
        {!analysis && !isLoading && !error && (
           <div className="text-center text-gray-500 h-full flex items-center justify-center">
             분석할 데이터를 선택하고 '분석 실행' 버튼을 클릭하세요.
           </div>
        )}
        {isLoading && (
          <div className="text-center text-gray-500 h-full flex flex-col items-center justify-center">
             <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500 mb-4"></div>
             <p>Gemini AI가 데이터를 분석하고 있습니다...</p>
          </div>
        )}
        {error && <p className="text-red-500">{error}</p>}
        {analysis && (
          <div
            className="prose prose-sm dark:prose-invert max-w-none"
            dangerouslySetInnerHTML={{ __html: analysis.replace(/\n/g, '<br />') }}
          />
        )}
      </div>
    </div>
  );
};

export default GeminiAnalysis;