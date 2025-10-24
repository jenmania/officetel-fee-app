import React, { useState, useEffect, useCallback, useRef } from 'react';
import { SheetData } from '../types';
import { getApiErrorMessage, getDatabaseSchema, saveSchemaAndData, SchemaTable, SchemaField, DatabaseSchema, deleteMysqlDatabase } from '../services/apiService';
import { parseMultiSheetFile } from '../services/sheetParser';
import { MysqlIcon, ChevronDownIcon, DatabaseIcon, UploadIcon, PlusIcon, LoadingIcon, TrashIcon } from '../constants';
import ConnectionError from './ConnectionError';
import axios from 'axios';

// --- 필드 타입 추론 헬퍼 함수 ---
const isInt = (s: string) => /^-?\d+$/.test(s);
const isFloat = (s: string) => /^-?\d+(\.\d+)?$/.test(s) && !isInt(s);
const isDateTime = (s: string) => {
    return /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(s) && !isNaN(new Date(s).getTime());
};

const inferColumnType = (data: SheetData, columnIndex: number): string => {
    const sampleSize = Math.min(data.length, 51); // 헤더 제외 최대 50개 행 샘플링
    if (sampleSize <= 1) return 'VARCHAR(255)';

    let hasInt = true;
    let hasFloat = true;
    let hasDateTime = true;

    for (let i = 1; i < sampleSize; i++) {
        const cellValue = data[i]?.[columnIndex]?.trim();
        if (!cellValue) continue;

        if (hasDateTime && !isDateTime(cellValue)) hasDateTime = false;
        if (hasInt && !isInt(cellValue)) hasInt = false;
        // Float 체크는 Int가 아닌 경우에만 의미가 있습니다.
        if (hasFloat && (!isFloat(cellValue) && !isInt(cellValue))) hasFloat = false;
        
        if (!hasInt && !hasFloat && !hasDateTime) break;
    }
    
    if (hasInt) return 'INT';
    if (hasFloat) return 'DOUBLE';
    if (hasDateTime) return 'DATETIME';
    
    return 'VARCHAR(255)';
};

// 단일 데이터베이스용 아코디언
interface DatabaseAccordionProps {
  dbName: string;
  isCurrent: boolean;
  onSelect: (dbName: string) => void;
  onDelete: (dbName: string) => void;
  isDeleting: boolean;
}

const DatabaseAccordion: React.FC<DatabaseAccordionProps> = ({ dbName, isCurrent, onSelect, onDelete, isDeleting }) => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className={`border rounded-lg overflow-hidden transition-all ${isCurrent ? 'border-blue-500 ring-2 ring-blue-500/50' : 'border-gray-200 dark:border-gray-700'}`}>
      <div
        className={`w-full flex justify-between items-center p-4 ${isCurrent ? 'bg-blue-50 dark:bg-blue-900/30' : 'bg-gray-50 dark:bg-gray-700/50'}`}
      >
        <div className="flex items-center font-semibold text-lg text-gray-800 dark:text-gray-200 cursor-pointer flex-grow min-w-0" onClick={() => setIsOpen(!isOpen)}>
          {/* FIX: Changed from JSX element variable to component call to match updated definition. */}
          <DatabaseIcon />
          <span className="ml-3 font-mono truncate" title={dbName}>{dbName}</span>
          {isCurrent && <span className="ml-3 text-xs font-bold text-blue-600 dark:text-blue-300 px-2 py-1 bg-blue-100 dark:bg-blue-800 rounded-full flex-shrink-0">CURRENT</span>}
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
            <button
                onClick={() => onDelete(dbName)}
                disabled={isDeleting}
                className="p-2 text-sm font-semibold text-red-600 rounded-md hover:bg-red-100 dark:text-red-400 dark:hover:bg-red-900/50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500 disabled:opacity-50 disabled:cursor-not-allowed"
                title={`${dbName} 데이터베이스 삭제`}
            >
                <TrashIcon className="h-5 w-5" />
            </button>
            <button
                onClick={() => onSelect(dbName)}
                disabled={isCurrent || isDeleting}
                className="px-4 py-1.5 text-sm font-semibold text-white bg-blue-600 rounded-md shadow-sm hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:bg-gray-400 disabled:cursor-not-allowed disabled:dark:bg-gray-600"
            >
                {isCurrent ? '선택됨' : '선택'}
            </button>
            <button onClick={() => setIsOpen(!isOpen)} aria-expanded={isOpen} className="p-2 rounded-full hover:bg-gray-200 dark:hover:bg-gray-600">
                <ChevronDownIcon className={`w-6 h-6 transform transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
            </button>
        </div>
      </div>
      {isOpen && (
        <div className="p-4 bg-white dark:bg-gray-800 border-t border-gray-200 dark:border-gray-700">
            <p className="text-gray-500 text-sm">
                이 데이터베이스를 선택하여 앱의 다른 메뉴에서 데이터를 조회하고 관리할 수 있습니다.
            </p>
        </div>
      )}
    </div>
  );
};

interface CreateTablesFromExcelModalProps {
    isOpen: boolean;
    onClose: () => void;
    currentDb: string;
    onSuccess: () => Promise<void>;
}

const CreateTablesFromExcelModal: React.FC<CreateTablesFromExcelModalProps> = ({ isOpen, onClose, currentDb, onSuccess }) => {
    const [file, setFile] = useState<File | null>(null);
    const [isProcessing, setIsProcessing] = useState(false);
    const [status, setStatus] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [parsedSchema, setParsedSchema] = useState<DatabaseSchema | null>(null);
    const [parsedData, setParsedData] = useState<Record<string, SheetData> | null>(null);

    const fileInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (isOpen) {
            setFile(null);
            setIsProcessing(false);
            setStatus('');
            setError(null);
            setParsedSchema(null);
            setParsedData(null);
        }
    }, [isOpen]);

    const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const selectedFile = event.target.files?.[0];
        if (!selectedFile) return;

        setFile(selectedFile);
        setError(null);
        setStatus('파일 파싱 중...');
        setIsProcessing(true);

        try {
            const multiSheetData = await parseMultiSheetFile(selectedFile);
            const newSchema: DatabaseSchema = { schemas: [], relations: [] };

            for (const sheetName in multiSheetData) {
                const sheetData = multiSheetData[sheetName];
                if (sheetData.length < 1 || sheetData[0].length === 0) continue;
                const headers = sheetData[0];
                const fields: SchemaField[] = headers.map((header, index) => ({
                    name: header || `column_${index + 1}`,
                    type: inferColumnType(sheetData, index),
                    constraints: '',
                    description: 'From Excel',
                }));
                const newTableSchema: SchemaTable = { tableName: sheetName, fields };
                newSchema.schemas.push(newTableSchema);
            }
            if(newSchema.schemas.length === 0) throw new Error("Excel 파일에서 유효한 데이터를 가진 시트를 찾을 수 없습니다.");

            setParsedSchema(newSchema);
            setParsedData(multiSheetData);
            setStatus(`파싱 완료: ${newSchema.schemas.length}개의 테이블이 생성 또는 업데이트됩니다.`);
        } catch (err) {
            setError(getApiErrorMessage(err));
            setStatus('');
            setFile(null);
        } finally {
            setIsProcessing(false);
        }
    };
    
    const handleCreate = async () => {
        if (!currentDb || !parsedSchema || !parsedData) return;

        setError(null);
        setStatus(`'${currentDb}' 데이터베이스에 테이블 생성 중...`);
        setIsProcessing(true);

        try {
            // 1. 현재 데이터베이스의 스키마를 가져옵니다.
            let originalSchema: DatabaseSchema;
            try {
                originalSchema = await getDatabaseSchema();
            } catch (err) {
                // 스키마가 없는 비어있는 DB인 경우(404), 빈 스키마로 간주합니다.
                if (axios.isAxiosError(err) && err.response?.status === 404) {
                    originalSchema = { schemas: [], relations: [] };
                } else {
                    throw err; // 그 외 다른 오류는 다시 던집니다.
                }
            }

            // 2. 기존 스키마와 새로 파싱된 스키마를 병합합니다.
            const parsedTableNames = new Set(parsedSchema.schemas.map(s => s.tableName));
            const finalSchemas = [
                // Excel 파일의 시트와 이름이 겹치지 않는 기존 테이블들은 그대로 유지합니다.
                ...originalSchema.schemas.filter(s => !parsedTableNames.has(s.tableName)),
                // Excel 파일에서 가져온 새 테이블(또는 덮어쓸 테이블) 스키마를 추가합니다.
                ...parsedSchema.schemas
            ];
             // 관계는 기존 관계를 그대로 유지합니다.
            const finalSchema: DatabaseSchema = {
                schemas: finalSchemas,
                relations: originalSchema.relations,
            };

            // 3. 통합된 `saveSchemaAndData` API를 호출합니다.
            // 백엔드는 `parsedData`에 포함된 테이블들을 덮어쓰도록 개선되었습니다.
            await saveSchemaAndData(finalSchema, parsedData, originalSchema);
            
            await onSuccess();
            onClose();

        } catch (err) {
            setError(getApiErrorMessage(err));
            setStatus('생성 실패.');
        } finally {
            setIsProcessing(false);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-black bg-opacity-60 z-50 flex justify-center items-center p-4">
            <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl w-full max-w-2xl">
                <div className="p-5 border-b border-gray-200 dark:border-gray-700">
                    <h3 className="text-lg font-semibold text-gray-900 dark:text-white">Excel 파일로 테이블 생성</h3>
                </div>
                <div className="p-6 space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">1. 대상 데이터베이스</label>
                        <p className="w-full px-3 py-2 bg-gray-100 dark:bg-gray-700/50 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm font-mono">{currentDb}</p>
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">2. 테이블로 변환할 Excel 파일</label>
                        <label
                            htmlFor="excel-file-upload-tables"
                            className={`flex flex-col items-center justify-center w-full h-32 px-4 transition bg-white dark:bg-gray-700 border-2 border-gray-300 dark:border-gray-600 border-dashed rounded-md appearance-none ${!isProcessing ? 'cursor-pointer hover:border-blue-400' : ''}`}
                        >
                            <UploadIcon />
                            <span className="font-medium text-gray-600 dark:text-gray-300 mt-2 text-center">
                                {file ? file.name : '여기를 클릭하여 .xlsx 또는 .xls 파일 업로드'}
                            </span>
                            <input
                                id="excel-file-upload-tables" ref={fileInputRef} type="file" accept=".xls,.xlsx"
                                className="hidden" onChange={handleFileChange} disabled={isProcessing}
                            />
                        </label>
                    </div>
                    <div className="h-12 text-sm text-gray-600 dark:text-gray-300 flex items-center justify-center">
                        {status && !error && <p>{status}</p>}
                        {error && <p className="text-red-500 font-medium">{error}</p>}
                    </div>
                </div>
                <div className="px-5 py-3 bg-gray-50 dark:bg-gray-700/50 flex justify-end items-center gap-3">
                    <button type="button" onClick={onClose} disabled={isProcessing} className="px-4 py-2 text-sm font-medium text-gray-700 bg-white dark:bg-gray-600 dark:text-gray-200 border border-gray-300 dark:border-gray-500 rounded-md shadow-sm hover:bg-gray-50">취소</button>
                    <button
                        type="button" onClick={handleCreate} disabled={!file || isProcessing || !!error}
                        className="flex items-center justify-center px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md shadow-sm hover:bg-blue-700 disabled:bg-gray-400"
                    >
                        {/* FIX: Updated LoadingIcon usage to be a component call. */}
                        {isProcessing && status.includes('생성') ? <><LoadingIcon /><span>생성 중...</span></> : <><PlusIcon className="w-5 h-5 mr-2" /><span>생성</span></>}
                    </button>
                </div>
            </div>
        </div>
    );
};


// 메인 뷰 컴포넌트
interface DatabaseSelectorViewProps {
  databases: string[];
  currentDb: string;
  onDbChange: (dbName: string) => void;
  error: string | null;
  onRefresh: () => void;
  onDatabaseCreated: (newDbName: string) => Promise<void>;
  onTablesCreated: () => Promise<void>;
}

const DatabaseSelectorView: React.FC<DatabaseSelectorViewProps> = ({ databases, currentDb, onDbChange, error, onRefresh, onDatabaseCreated, onTablesCreated }) => {
  const [isCreateTableModalOpen, setIsCreateTableModalOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [notification, setNotification] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  
  useEffect(() => {
    if (notification || localError) {
      const timer = setTimeout(() => {
        setNotification(null);
        setLocalError(null);
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [notification, localError]);
  
  const handleDeleteDatabase = async (dbName: string) => {
    if (!window.confirm(`정말로 '${dbName}' 데이터베이스를 삭제하시겠습니까? 이 작업은 되돌릴 수 없습니다.`)) {
      return;
    }

    setIsDeleting(true);
    setLocalError(null);
    setNotification(null);

    try {
      const result = await deleteMysqlDatabase(dbName);
      setNotification(result.message);
      onRefresh();
    } catch (err) {
      setLocalError(getApiErrorMessage(err));
    } finally {
      setIsDeleting(false);
    }
  };


  return (
    <div className="max-w-4xl mx-auto">
      <section className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-lg">
        <div className="flex flex-wrap justify-between items-center gap-4 mb-4">
            <div className="flex items-center gap-3">
                <MysqlIcon/>
                <h2 className="text-2xl font-bold text-gray-900 dark:text-gray-100">MySQL 데이터베이스 브라우저</h2>
            </div>
            <div className="flex items-center gap-2">
                <button
                  onClick={() => setIsCreateTableModalOpen(true)}
                  disabled={!currentDb}
                  className="flex items-center justify-center px-4 py-2 text-sm font-medium text-white bg-green-600 rounded-md hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500 disabled:bg-gray-400 disabled:cursor-not-allowed"
                >
                    <PlusIcon className="w-5 h-5 mr-2" />
                    <span>엑셀 파일로 테이블 생성</span>
                </button>
            </div>
        </div>

        <p className="text-gray-600 dark:text-gray-400 mb-6">
          이곳에서 애플리케이션의 작업 대상이 될 MySQL 데이터베이스(스키마)를 선택할 수 있습니다.
          '선택' 버튼을 누르면 해당 데이터베이스가 앱의 다른 메뉴(예: '데이터베이스 관리', '관리비 내역 분석')에 반영됩니다.
        </p>
        
        {notification && (
          <div className="mb-4 p-3 bg-green-100 dark:bg-green-900/30 border-l-4 border-green-500 text-green-700 dark:text-green-200 rounded-md shadow-sm" role="alert">
            {notification}
          </div>
        )}
        {localError && (
          <div className="mb-4 p-3 bg-red-100 dark:bg-red-900/20 text-red-700 dark:text-red-300 rounded-lg" role="alert">
            {localError}
          </div>
        )}

        {error ? (
          <ConnectionError
            title="데이터베이스 목록 로딩 오류 (jenmania2)!"
            message={error}
            onRetry={onRefresh}
          />
        ) : (
          <div className="space-y-4">
            {databases.length > 0 ? (
              databases.map(db => (
                <DatabaseAccordion
                  key={db}
                  dbName={db}
                  isCurrent={db === currentDb}
                  onSelect={onDbChange}
                  onDelete={handleDeleteDatabase}
                  isDeleting={isDeleting}
                />
              ))
            ) : (
              <div className="text-center py-16 px-6 bg-gray-50 dark:bg-gray-700/50 border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-lg">
                <DatabaseIcon className="mx-auto h-12 w-12 text-gray-400" />
                <h3 className="mt-4 text-xl font-semibold text-gray-900 dark:text-gray-100">데이터베이스가 없습니다</h3>
                <p className="mt-2 text-base text-gray-500 dark:text-gray-400">
                  '데이터베이스 관리' 메뉴에서 새 데이터베이스를 생성하거나,
                  <br/>
                  서버에 데이터베이스가 있는지 확인해주세요.
                </p>
              </div>
            )}
          </div>
        )}
      </section>
      
       <CreateTablesFromExcelModal
        isOpen={isCreateTableModalOpen}
        onClose={() => setIsCreateTableModalOpen(false)}
        currentDb={currentDb}
        onSuccess={onTablesCreated}
      />
    </div>
  );
};

export default DatabaseSelectorView;
