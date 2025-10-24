

import React, { useState, useCallback } from 'react';
import { askAi } from '../services/geminiService';
import { SparklesIcon, LoadingIcon } from '../constants';

const AskAiView: React.FC = () => {
  const [prompt, setPrompt] = useState('');
  const [response, setResponse] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSendPrompt = useCallback(async () => {
    if (!prompt.trim()) {
      setError('질문을 입력해주세요.');
      return;
    }

    setIsLoading(true);
    setResponse('');
    setError(null);
    try {
      const result = await askAi(prompt);
      setResponse(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI와 통신 중 알 수 없는 오류가 발생했습니다.');
    } finally {
      setIsLoading(false);
    }
  }, [prompt]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        handleSendPrompt();
    }
  };


  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <section className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-lg">
        <h2 className="text-2xl font-bold mb-1 text-gray-900 dark:text-gray-100 flex items-center">
          <SparklesIcon className="w-7 h-7 mr-2 text-blue-500" />
          AI에게 묻기
        </h2>
        <p className="text-gray-600 dark:text-gray-400">
          궁금한 점을 AI에게 자유롭게 질문하고 답변을 받아보세요.
        </p>
      </section>

      <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-lg space-y-4">
        <div>
          <label htmlFor="ai-prompt" className="block text-lg font-semibold text-gray-800 dark:text-gray-200 mb-2">
            질문 입력
          </label>
          <textarea
            id="ai-prompt"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={handleKeyDown}
            rows={4}
            className="w-full p-3 border rounded-md bg-gray-50 dark:bg-gray-700 border-gray-300 dark:border-gray-600 focus:ring-blue-500 focus:border-blue-500 transition"
            placeholder="예: 관리비 항목 중 '일반관리비'는 보통 어떤 비용으로 구성되나요?"
            disabled={isLoading}
          />
           <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Shift + Enter를 눌러 줄바꿈할 수 있습니다.</p>
        </div>
        <button
          onClick={handleSendPrompt}
          disabled={!prompt.trim() || isLoading}
          className="w-full flex items-center justify-center px-4 py-3 text-white font-semibold bg-blue-600 rounded-md transition-colors hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:bg-gray-400 disabled:cursor-not-allowed disabled:dark:bg-gray-600"
        >
          {/* FIX: Changed to use LoadingIcon as a component. It was previously erroring because it was a JSX constant. */}
          {isLoading ? (
            <><LoadingIcon /> <span>답변 생성 중...</span></>
          ) : (
            '보내기'
          )}
        </button>
      </div>

      <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-lg space-y-4 min-h-[300px] flex flex-col">
        <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200">
          AI 답변 (편집 가능)
        </h3>
        <div className="flex-grow">
          {error && (
            <div className="h-full flex items-center justify-center p-4 bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300 rounded-lg">
                {error}
            </div>
          )}
          {!error && isLoading && (
             <div className="h-full flex flex-col items-center justify-center text-gray-500">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500 mb-4"></div>
                <p>AI가 질문에 대해 생각하고 있습니다...</p>
             </div>
          )}
          {!error && !isLoading && (
            <textarea
              value={response}
              onChange={(e) => setResponse(e.target.value)}
              rows={10}
              className="w-full h-full p-3 border rounded-md bg-gray-50 dark:bg-gray-700 border-gray-200 dark:border-gray-600 focus:ring-blue-500 focus:ring-blue-500 transition resize-none"
              placeholder="이곳에 AI의 답변이 표시됩니다."
            />
          )}
        </div>
      </div>
    </div>
  );
};

export default AskAiView;