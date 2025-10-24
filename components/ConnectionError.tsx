
import React from 'react';

interface ConnectionErrorProps {
  title: string;
  message: string | null;
  onRetry?: () => void;
}

const ConnectionError: React.FC<ConnectionErrorProps> = ({ title, message, onRetry }) => {
  return (
    <div className="p-4 my-2 bg-red-100 dark:bg-red-900/20 border-l-4 border-red-500 text-red-700 dark:text-red-200 rounded-lg max-w-4xl mx-auto" role="alert">
      
      <div className="flex items-center mb-3">
        <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 text-red-600 dark:text-red-400 mr-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
        </svg>
        <h3 className="font-bold text-lg text-red-800 dark:text-red-100">{title}</h3>
      </div>
      
      <p className="font-semibold mb-2 text-red-800 dark:text-red-200">오류 메시지:</p>
      <div className="p-3 bg-white dark:bg-gray-800 rounded-md text-gray-800 dark:text-gray-200">
        <p className="text-sm">{message || '서버로부터 구체적인 오류 메시지를 받지 못했습니다.'}</p>
      </div>

      {onRetry && (
        <div className="mt-6 text-center">
          <button
            onClick={onRetry}
            className="px-5 py-2 text-sm font-medium text-white bg-red-600 rounded-md hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-red-100 dark:focus:ring-offset-gray-900 focus:ring-red-500"
          >
            다시 시도
          </button>
        </div>
      )}
    </div>
  );
};

export default ConnectionError;
