import React, { useState, useCallback, useRef } from 'react';
import { SheetData } from '../types';
import { parseSheetFile } from '../services/sheetParser';
import { UploadIcon } from '../constants';

interface FileUploaderProps {
  id: string;
  title: string;
  onFileUpload: (data: SheetData) => void;
  onError: (error: Error) => void;
  disabled: boolean;
}

const FileUploader: React.FC<FileUploaderProps> = ({ id, title, onFileUpload, onError, disabled }) => {
  const [fileName, setFileName] = useState<string | null>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [encoding, setEncoding] = useState('EUC-KR');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = useCallback(async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    setIsParsing(true);
    try {
      const data = await parseSheetFile(file, encoding);
      onFileUpload(data);
    } catch (err) {
      onError(err as Error);
      setFileName(null);
    } finally {
      setIsParsing(false);
    }
  }, [onFileUpload, onError, encoding]);

  const handleDrop = useCallback((event: React.DragEvent<HTMLLabelElement>) => {
      event.preventDefault();
      event.stopPropagation();
      if(fileInputRef.current) {
          fileInputRef.current.files = event.dataTransfer.files;
          handleFileChange({ target: fileInputRef.current } as React.ChangeEvent<HTMLInputElement>);
      }
  }, [handleFileChange]);

  const handleDragOver = (event: React.DragEvent<HTMLLabelElement>) => {
      event.preventDefault();
      event.stopPropagation();
  };

  return (
    <div className={`transition-opacity ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}>
      <div className="flex justify-between items-center mb-2">
        <h3 className="font-semibold">{title}</h3>
        <div className="flex items-center space-x-2">
            <label htmlFor={`${id}-encoding`} className="text-sm font-medium text-gray-600 dark:text-gray-300">인코딩 (CSV 전용):</label>
            <select
              id={`${id}-encoding`}
              value={encoding}
              onChange={(e) => setEncoding(e.target.value)}
              disabled={disabled || isParsing}
              className="text-sm p-1 border rounded-md bg-gray-50 dark:bg-gray-700 border-gray-300 dark:border-gray-600 focus:ring-blue-500 focus:border-blue-500"
            >
              <option value="UTF-8">UTF-8</option>
              <option value="EUC-KR">EUC-KR (완성형)</option>
            </select>
        </div>
      </div>
      <label
        htmlFor={id}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        className={`flex flex-col items-center justify-center w-full h-32 px-4 transition bg-white dark:bg-gray-700 border-2 border-gray-300 dark:border-gray-600 border-dashed rounded-md appearance-none ${!disabled ? 'cursor-pointer hover:border-blue-400 dark:hover:border-blue-500' : ''}`}
      >
        <span className="flex items-center space-x-2">
          {/* UploadIcon은 React 컴포넌트이므로 JSX 태그로 렌더링해야 합니다. */}
          <UploadIcon />
          <span className="font-medium text-gray-600 dark:text-gray-300">
            {isParsing ? '파일 처리 중...' : fileName || '여기에 CSV 또는 Excel 파일을 드래그하거나 클릭하여 업로드하세요.'}
          </span>
        </span>
        <input 
          id={id} 
          ref={fileInputRef}
          type="file" 
          accept=".csv,.xls,.xlsx" 
          className="hidden" 
          onChange={handleFileChange}
          disabled={disabled || isParsing}
        />
      </label>
    </div>
  );
};

export default FileUploader;