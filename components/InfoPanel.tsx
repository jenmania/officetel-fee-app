import React from 'react';

interface InfoPanelProps {
  title: string;
  message: string | null;
  onAction?: () => void;
  actionLabel?: string;
}

const InfoPanel: React.FC<InfoPanelProps> = ({ title, message, onAction, actionLabel }) => {
  return (
    <div className="p-6 my-2 bg-blue-50 dark:bg-blue-900/20 text-blue-800 dark:text-blue-200 border-l-4 border-blue-400 rounded-lg max-w-4xl mx-auto" role="region" aria-labelledby="info-panel-title">
      <h3 id="info-panel-title" className="font-bold text-lg mb-2">{title}</h3>
      {message && <p className="mb-4">{message}</p>}
      
      {onAction && actionLabel && (
        <div className="mt-6 text-left">
          <button
            onClick={onAction}
            className="px-5 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-blue-50 dark:focus:ring-offset-gray-900 focus:ring-blue-500"
          >
            {actionLabel}
          </button>
        </div>
      )}
    </div>
  );
};

export default InfoPanel;
