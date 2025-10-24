import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  getDatabaseSchema,
  saveSchemaAndData,
  resetDatabase,
  createDatabase,
  DatabaseSchema,
  SchemaTable,
  SchemaRelation,
  SchemaField,
  getApiErrorMessage,
} from '../services/apiService';
import { SheetData } from '../types';
import { parseMultiSheetFile } from '../services/sheetParser';
import { DatabaseIcon, UploadIcon, LoadingIcon, LinkIcon, TrashIcon, PlusIcon } from '../constants';
import InfoPanel from './InfoPanel';

// --- ConfirmModal (in-app confirm) ---
interface ConfirmModalProps {
  isOpen: boolean;
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}
const ConfirmModal: React.FC<ConfirmModalProps> = ({ isOpen, title, message, confirmLabel = '확인', cancelLabel = '취소', onConfirm, onCancel }) => {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black bg-opacity-50">
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl max-w-lg w-full">
        <div className="p-4 border-b dark:border-gray-700">
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white">{title || '확인'}</h3>
        </div>
        <div className="p-4">
          <p className="text-gray-700 dark:text-gray-300">{message}</p>
        </div>
        <div className="p-4 flex justify-end gap-2 border-t dark:border-gray-700">
          <button onClick={onCancel} className="px-4 py-2 bg-white dark:bg-gray-700 rounded-md border hover:bg-gray-50">
            {cancelLabel}
          </button>
          <button onClick={onConfirm} className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700">
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

// 상태 업데이트가 항상 감지되도록 깊은 복사를 수행하는 헬퍼
const deepCopySchema = (schema: DatabaseSchema | null): DatabaseSchema | null => {
  if (!schema) return null;
  return {
    schemas: schema.schemas.map((s) => ({
      ...s,
      fields: s.fields.map((f) => ({ ...f })),
    })),
    relations: schema.relations.map((r) => ({ ...r })),
  };
};

// --- 필드 타입 추론 헬퍼 함수 ---
const isInt = (s: string) => /^-?\d+$/.test(s);
const isFloat = (s: string) => /^-?\d+(\.\d+)?$/.test(s) && !isInt(s);
const isDateTime = (s: string) => {
  return /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(s) && !isNaN(new Date(s).getTime());
};

const inferColumnType = (data: SheetData, columnIndex: number): string => {
  const sampleSize = Math.min(data.length, 51);
  if (sampleSize <= 1) return 'VARCHAR(255)';

  let couldBeInt = true;
  let couldBeDouble = true;
  let couldBeDateTime = true;

  for (let i = 1; i < sampleSize; i++) {
    const cell = data[i]?.[columnIndex]?.trim();
    if (!cell) continue;

    const isCellInt = isInt(cell);
    const isCellFloat = isFloat(cell);
    const isCellDateTime = isDateTime(cell);

    if (!isCellInt && !isCellFloat) {
      couldBeDouble = false;
    }
    if (!isCellInt) {
      couldBeInt = false;
    }
    if (!isCellDateTime) {
      couldBeDateTime = false;
    }
    if (!couldBeDouble && !couldBeDateTime) return 'VARCHAR(255)';
  }

  if (couldBeInt) return 'INT';
  if (couldBeDouble) return 'DOUBLE';
  if (couldBeDateTime) return 'DATETIME';
  return 'VARCHAR(255)';
};

interface SchemaTableViewProps {
  table: SchemaTable;
  relationFields: string[];
  isDefaultTable: boolean;
  isProcessing: boolean;
}

const SchemaTableView: React.FC<SchemaTableViewProps> = ({ table, relationFields, isDefaultTable }) => (
  <div className="bg-white dark:bg-gray-800 rounded-lg shadow-lg overflow-hidden flex-1 min-w-[45%]">
    <div className="flex items-center justify-between p-4 border-b border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-700/50">
      <div className="flex items-center">
        <DatabaseIcon />
        <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200">{table.tableName}</h3>
        {isDefaultTable && (
          <span className="ml-3 px-3 py-1 text-xs font-medium text-gray-500 bg-gray-200 dark:bg-gray-600 dark:text-gray-300 rounded-full">기본 테이블</span>
        )}
      </div>
    </div>
    <div className="overflow-x-auto">
      <table className="w-full text-sm text-left text-gray-600 dark:text-gray-400">
        <thead className="text-xs text-gray-700 uppercase bg-gray-100 dark:bg-gray-700 dark:text-gray-300">
          <tr>
            <th scope="col" className="px-6 py-3">필드명</th>
            <th scope="col" className="px-6 py-3">필드 종류</th>
            <th scope="col" className="px-6 py-3">제약 조건</th>
            <th scope="col" className="px-6 py-3">설명</th>
          </tr>
        </thead>
        <tbody>
          {table.fields.map((field) => (
            <tr
              key={field.name}
              className={`border-b dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-600 ${relationFields.includes(field.name) ? 'bg-blue-50 dark:bg-blue-900/30' : 'bg-white dark:bg-gray-800'}`}
            >
              <td className="px-6 py-4 font-medium text-gray-900 dark:text-white whitespace-nowrap">{field.name}</td>
              <td className="px-6 py-4 font-mono text-blue-600 dark:text-blue-400">{field.type}</td>
              <td className="px-6 py-4">
                {field.constraints ? (
                  <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200">{field.constraints}</span>
                ) : (
                  '-'
                )}
              </td>
              <td className="px-6 py-4">{field.description}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </div>
);

interface LinkTablesModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLink: (relation: Omit<SchemaRelation, 'type'>) => void;
  schema: DatabaseSchema | null;
  isLinking: boolean;
}

const LinkTablesModal: React.FC<LinkTablesModalProps> = ({ isOpen, onClose, onLink, schema, isLinking }) => {
  const [toTable, setToTable] = useState('');
  const [toColumn, setToColumn] = useState('');
  const [fromTable, setFromTable] = useState('');
  const [fromColumn, setFromColumn] = useState('');

  useEffect(() => {
    if (isOpen) {
      setToTable('');
      setToColumn('');
      setFromTable('');
      setFromColumn('');
    }
  }, [isOpen]);

  useEffect(() => setToColumn(''), [toTable]);
  useEffect(() => setFromColumn(''), [fromTable]);

  const toTableFields = schema?.schemas.find((t) => t.tableName === toTable)?.fields || [];
  const fromTableFields = schema?.schemas.find((t) => t.tableName === fromTable)?.fields || [];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!toTable || !toColumn || !fromTable || !fromColumn) return;
    onLink({ toTable, toColumn, fromTable, fromColumn });
  };

  if (!isOpen) return null;

  const isValid = toTable && toColumn && fromTable && fromColumn;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-60 z-50 flex justify-center items-center p-4" role="dialog" aria-modal="true">
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col">
        <div className="flex justify-between items-center p-4 border-b border-gray-200 dark:border-gray-700">
          <h3 className="text-xl font-semibold">테이블 관계 설정</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 p-1 rounded-full" aria-label="Close modal">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path></svg>
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-6 overflow-y-auto">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-4 border rounded-md border-gray-200 dark:border-gray-600">
            <div className="space-y-2">
              <label htmlFor="toTable" className="block text-sm font-medium text-gray-700 dark:text-gray-300">마스터 테이블 (One)</label>
              <select id="toTable" value={toTable} onChange={(e) => setToTable(e.target.value)} className="mt-1 block w-full px-3 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm">
                <option value="" disabled>테이블 선택...</option>
                {schema?.schemas.map((t) => <option key={t.tableName} value={t.tableName}>{t.tableName}</option>)}
              </select>
            </div>
            <div className="space-y-2">
              <label htmlFor="toColumn" className="block text-sm font-medium text-gray-700 dark:text-gray-300">마스터 연결 필드</label>
              <select id="toColumn" value={toColumn} onChange={(e) => setToColumn(e.target.value)} disabled={!toTable} className="mt-1 block w-full px-3 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm disabled:opacity-50">
                <option value="" disabled>필드 선택...</option>
                {toTableFields.map((f) => <option key={f.name} value={f.name}>{f.name}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-4 border rounded-md border-gray-200 dark:border-gray-600">
            <div className="space-y-2">
              <label htmlFor="fromTable" className="block text-sm font-medium text-gray-700 dark:text-gray-300">디테일 테이블 (Many)</label>
              <select id="fromTable" value={fromTable} onChange={(e) => setFromTable(e.target.value)} className="mt-1 block w-full px-3 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm">
                <option value="" disabled>테이블 선택...</option>
                {schema?.schemas.map((t) => <option key={t.tableName} value={t.tableName}>{t.tableName}</option>)}
              </select>
            </div>
            <div className="space-y-2">
              <label htmlFor="fromColumn" className="block text-sm font-medium text-gray-700 dark:text-gray-300">디테일 연결 필드 (FK)</label>
              <select id="fromColumn" value={fromColumn} onChange={(e) => setFromColumn(e.target.value)} disabled={!fromTable} className="mt-1 block w-full px-3 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm disabled:opacity-50">
                <option value="" disabled>필드 선택...</option>
                {fromTableFields.map((f) => <option key={f.name} value={f.name}>{f.name}</option>)}
              </select>
            </div>
          </div>
          <div className="flex justify-end items-center p-4 border-t border-gray-200 dark:border-gray-700">
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-medium text-gray-700 bg-white dark:bg-gray-600 dark:text-gray-200 border border-gray-300 dark:border-gray-500 rounded-md shadow-sm hover:bg-gray-50 dark:hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 mr-3">취소</button>
            <button type="submit" disabled={!isValid || isLinking} className="flex items-center justify-center px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md shadow-sm hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:bg-gray-400 disabled:cursor-not-allowed">
              {isLinking ? (<><LoadingIcon /> <span>연결 중...</span></>) : (<><LinkIcon className="w-5 h-5 mr-2" /><span>관계 생성</span></>)}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface CreateDatabaseModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (dbName: string, initialize: boolean) => void;
  isCreating: boolean;
}

const CreateDatabaseModal: React.FC<CreateDatabaseModalProps> = ({ isOpen, onClose, onCreate, isCreating }) => {
  const [dbName, setDbName] = useState('');
  const [initialize, setInitialize] = useState(true);
  const dbNameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setDbName('');
      setInitialize(true);
      setTimeout(() => dbNameInputRef.current?.focus(), 100);
    }
  }, [isOpen]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (dbName.trim()) onCreate(dbName.trim(), initialize);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-60 z-50 flex justify-center items-center p-4" role="dialog" aria-modal="true">
      <form onSubmit={handleSubmit} className="bg-white dark:bg-gray-800 rounded-lg shadow-xl w-full max-w-md">
        <div className="p-5 border-b border-gray-200 dark:border-gray-700">
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white">새 데이터베이스 생성</h3>
        </div>
        <div className="p-5 space-y-4">
          <div>
            <label htmlFor="dbName" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">데이터베이스 이름</label>
            <input id="dbName" ref={dbNameInputRef} type="text" value={dbName} onChange={(e) => setDbName(e.target.value)} placeholder="예: my_new_project_db" className="w-full px-3 py-2 bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 sm:text-sm" required disabled={isCreating} />
          </div>
          <div className="flex items-center">
            <input id="initialize" type="checkbox" checked={initialize} onChange={(e) => setInitialize(e.target.checked)} className="h-4 w-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500" disabled={isCreating} />
            <label htmlFor="initialize" className="ml-2 block text-sm text-gray-900 dark:text-gray-300">기본 스키마 및 데이터로 초기화</label>
          </div>
        </div>
        <div className="px-5 py-3 bg-gray-50 dark:bg-gray-700/50 flex justify-end items-center gap-3">
          <button type="button" onClick={onClose} disabled={isCreating} className="px-4 py-2 text-sm font-medium text-gray-700 bg-white dark:bg-gray-600 dark:text-gray-200 border border-gray-300 dark:border-gray-500 rounded-md shadow-sm hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-50">취소</button>
          <button type="submit" disabled={!dbName.trim() || isCreating} className="flex items-center justify-center px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md shadow-sm hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:bg-gray-400">
            {isCreating ? (<><LoadingIcon /> <span>생성 중...</span></>) : (<><PlusIcon className="w-5 h-5 mr-2" /> <span>생성</span></>)}
          </button>
        </div>
      </form>
    </div>
  );
};

interface DatabaseSchemaViewProps {
  initialSchema: DatabaseSchema | null;
  onSchemaChange: () => Promise<void>;
  onDatabaseCreated: (newDbName: string) => Promise<void>;
}

const DatabaseSchemaView: React.FC<DatabaseSchemaViewProps> = ({ initialSchema, onSchemaChange, onDatabaseCreated }) => {
  const [originalSchema, setOriginalSchema] = useState<DatabaseSchema | null>(null);
  const [schema, setSchema] = useState<DatabaseSchema | null>(null);
  const [newTablesData, setNewTablesData] = useState<Record<string, SheetData>>({});

  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [isLinkingModalOpen, setIsLinkingModalOpen] = useState<boolean>(false);
  const [isCreateDbModalOpen, setIsCreateDbModalOpen] = useState<boolean>(false);

  const [error, setError] = useState<string | null>(null);
  const [notification, setNotification] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const hasUnsavedChanges = JSON.stringify(schema) !== JSON.stringify(originalSchema);

  // confirm modal state
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmAction, setConfirmAction] = useState<null | 'save' | 'reset' | 'delete-relation'>(null);
  const [confirmPayload, setConfirmPayload] = useState<any>(null);

  useEffect(() => {
    const schemaCopy = deepCopySchema(initialSchema);
    setSchema(schemaCopy);
    setOriginalSchema(deepCopySchema(initialSchema));
    setNewTablesData({}); // 외부에서 스키마가 바뀌면 업로드 대기 데이터 초기화
  }, [initialSchema]);

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    event.target.value = '';
    setIsProcessing(true);
    setError(null);
    setNotification(`'${file.name}' 파일 처리 중...`);
    try {
      const multiSheetData = await parseMultiSheetFile(file);
      const newTablesDataBatch: Record<string, SheetData> = {};
      const newTableSchemas: Record<string, SchemaTable> = {};
      let tablesAddedOrReplaced = 0;
      for (const sheetName in multiSheetData) {
        const sheetData = multiSheetData[sheetName];
        if (!sheetData || sheetData.length < 2 || sheetData[0].length === 0) {
          console.warn(`'${sheetName}' 시트는 헤더가 없거나 데이터가 없어 건너뜁니다.`);
          continue;
        }
        const tableName = sheetName.trim();
        const headers = sheetData[0];
        const fields: SchemaField[] = headers.map((header, index) => ({
          name: header || `column_${index + 1}`,
          type: inferColumnType(sheetData, index),
          constraints: '',
          description: '사용자 업로드 데이터',
        }));
        newTableSchemas[tableName] = { tableName, fields };
        newTablesDataBatch[tableName] = sheetData;
        tablesAddedOrReplaced++;
      }
      if (tablesAddedOrReplaced === 0) throw new Error('업로드된 파일에서 헤더와 데이터가 모두 있는 유효한 시트를 찾을 수 없습니다.');
      setSchema((currentSchema) => {
        let newSchemaState = deepCopySchema(currentSchema) || { schemas: [], relations: [] };
        for (const tableName in newTableSchemas) {
          const newTableSchema = newTableSchemas[tableName];
          const tableIndex = newSchemaState.schemas.findIndex((s) => s.tableName === tableName);
          if (tableIndex > -1) newSchemaState.schemas[tableIndex] = newTableSchema;
          else newSchemaState.schemas.push(newTableSchema);
        }
        return newSchemaState;
      });
      setNewTablesData((currentData) => ({ ...currentData, ...newTablesDataBatch }));
      setNotification(`${tablesAddedOrReplaced}개의 테이블을 추가/덮어쓸 예정입니다. '변경사항 저장'을 클릭하여 확정하세요.`);
    } catch (err) {
      setError(getApiErrorMessage(err));
      setNotification(null);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleCreateDatabaseRequest = async (dbName: string, initialize: boolean) => {
    setIsProcessing(true);
    setError(null);
    setNotification(`'${dbName}' 데이터베이스 생성 중...`);
    try {
      const result = await createDatabase(dbName, initialize);
      setNotification(result.message);
      await onDatabaseCreated(dbName);
      setIsCreateDbModalOpen(false);
    } catch (err) {
      setError(getApiErrorMessage(err));
      setNotification(null);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleLinkTables = useCallback(async (relation: Omit<SchemaRelation, 'type'>) => {
    setIsProcessing(true);
    setError(null);
    try {
      const newRelation: SchemaRelation = { ...relation, type: 'One-to-Many' };
      setSchema((currentSchema) => {
        if (!currentSchema) return null;
        const relationExists = currentSchema.relations.some((r) => JSON.stringify(r) === JSON.stringify(newRelation));
        if (relationExists) throw new Error('해당 관계는 이미 존재합니다.');
        return { ...currentSchema, relations: [...currentSchema.relations, newRelation] };
      });
      setNotification(`관계가 추가되었습니다. '변경사항 저장'을 클릭하여 확정하세요.`);
      setIsLinkingModalOpen(false);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setIsProcessing(false);
    }
  }, []);

  // 삭제는 모달로 처리
  const handleDeleteRelation = useCallback((relationToDelete: SchemaRelation) => {
    setConfirmPayload(relationToDelete);
    setConfirmAction('delete-relation');
    setConfirmOpen(true);
  }, []);

  const performDeleteRelation = useCallback((relationToDelete: SchemaRelation) => {
    setSchema((current) => {
      if (!current) return null;
      return {
        ...current,
        relations: current.relations.filter((r) => r !== relationToDelete),
      };
    });
    setNotification(`관계가 삭제 대기중입니다. '변경사항 저장'을 클릭하여 확정하세요.`);
  }, []);

  // 저장 수행 함수
  const performSave = useCallback(async () => {
    if (!schema) return;
    setIsProcessing(true);
    setError(null);
    setNotification('변경사항을 데이터베이스에 저장하는 중...');
    try {
      const result = await saveSchemaAndData(schema, newTablesData, originalSchema);
      setNewTablesData({});
      await onSchemaChange();
      setNotification(result.message);
      console.log('[save] success:', result);
    } catch (err) {
      setError(getApiErrorMessage(err));
      setNotification(null);
      console.error('[save] error:', err);
    } finally {
      setIsProcessing(false);
    }
  }, [schema, newTablesData, originalSchema, onSchemaChange]);

  // 저장 요청 트리거: 모달 열기
  const handleSaveChanges = useCallback(() => {
    console.log('[save] clicked -> open modal');
    setConfirmAction('save');
    setConfirmOpen(true);
  }, []);

  const handleCancelChanges = useCallback(() => {
    setSchema(deepCopySchema(originalSchema));
    setNewTablesData({});
    setError(null);
    setNotification('모든 변경사항이 취소되었습니다.');
  }, [originalSchema]);

  // 초기화(리셋) 요청 트리거: 모달 열기
  const handleResetDatabase = useCallback(() => {
    setConfirmAction('reset');
    setConfirmOpen(true);
  }, []);

  const performReset = useCallback(async () => {
    setIsProcessing(true);
    setError(null);
    setNotification('데이터베이스를 초기화하는 중...');
    try {
      const result = await resetDatabase();
      await onSchemaChange();
      setNewTablesData({});
      setNotification(result.message);
    } catch (err) {
      setError(getApiErrorMessage(err) || '데이터베이스 초기화에 실패했습니다.');
      setNotification(null);
    } finally {
      setIsProcessing(false);
    }
  }, [onSchemaChange]);

  // Confirm modal actions
  const handleConfirm = useCallback(() => {
    setConfirmOpen(false);
    const action = confirmAction;
    if (action === 'save') {
      performSave();
    } else if (action === 'reset') {
      performReset();
    } else if (action === 'delete-relation' && confirmPayload) {
      performDeleteRelation(confirmPayload as SchemaRelation);
    }
    setConfirmAction(null);
    setConfirmPayload(null);
  }, [confirmAction, confirmPayload, performSave, performReset, performDeleteRelation]);

  const handleCancelConfirm = useCallback(() => {
    setConfirmOpen(false);
    setConfirmAction(null);
    setConfirmPayload(null);
    console.log('[confirm] cancelled');
  }, []);

  if (!schema) {
    return (
      <InfoPanel
        title="데이터베이스 관리"
        message="현재 애플리케이션에 로드된 스키마 정보가 없습니다. 데이터베이스를 초기화하여 기본 스키마를 생성하거나, 엑셀 파일을 업로드하여 새 테이블과 스키마를 만들 수 있습니다."
        actionLabel="데이터베이스 초기화 실행"
        onAction={handleResetDatabase}
      />
    );
  }

  return (
    <div className="space-y-8 max-w-7xl mx-auto">
      <section className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-lg">
        <div className="flex flex-wrap justify-between items-start gap-4">
          <div>
            <h2 className="text-2xl font-bold mb-2 text-gray-900 dark:text-gray-100">데이터베이스 관리</h2>
            <p className="text-gray-600 dark:text-gray-400">테이블을 생성/삭제하고 관계를 설정합니다. 변경 후 '변경사항 저장' 버튼을 눌러주세요.</p>
          </div>
          <div className="flex items-center flex-wrap gap-2">
            <button onClick={handleResetDatabase} disabled={isProcessing} className="flex items-center justify-center px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-md hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500 disabled:bg-gray-400 disabled:cursor-not-allowed">데이터베이스 초기화</button>
            <button onClick={() => setIsLinkingModalOpen(true)} disabled={isProcessing || (schema?.schemas?.length ?? 0) < 2} className="flex items-center justify-center px-4 py-2 text-sm font-medium text-white bg-green-600 rounded-md hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500 disabled:bg-gray-400 disabled:cursor-not-allowed">
              <LinkIcon className="w-5 h-5 mr-2" />
              <span>테이블 연결</span>
            </button>
            <input type="file" ref={fileInputRef} className="hidden" accept=".csv,.xls,.xlsx" onChange={handleFileChange} disabled={isProcessing} />
            <button onClick={() => fileInputRef.current?.click()} disabled={isProcessing} className="flex items-center justify-center px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-md hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:bg-gray-400 disabled:cursor-not-allowed">
              <UploadIcon className="w-5 h-5 mr-2" />
              <span>엑셀로 테이블 추가</span>
            </button>
            <button onClick={() => setIsCreateDbModalOpen(true)} disabled={isProcessing} className="flex items-center justify-center px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:bg-gray-400 disabled:cursor-not-allowed">
              <PlusIcon className="w-5 h-5 mr-2" />
              <span>데이터베이스 만들기</span>
            </button>
          </div>
        </div>

        {hasUnsavedChanges && (
          <div className="mt-4 p-4 bg-yellow-50 dark:bg-yellow-900/30 border-l-4 border-yellow-400 flex justify-between items-center rounded-md">
            <p className="font-semibold text-yellow-800 dark:text-yellow-200">저장되지 않은 변경사항이 있습니다.</p>
            <div className="flex gap-2">
              <button onClick={handleCancelChanges} disabled={isProcessing} className="px-4 py-2 text-sm font-medium text-gray-700 bg-white dark:bg-gray-600 dark:text-gray-200 border border-gray-300 dark:border-gray-500 rounded-md hover:bg-gray-100 disabled:opacity-50">취소</button>
              <button type="button" onClick={handleSaveChanges} disabled={isProcessing} className="flex items-center px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:bg-gray-400">
                {isProcessing ? (<><LoadingIcon /> <span>저장 중...</span></>) : ('변경사항 저장')}
              </button>
            </div>
          </div>
        )}

        {notification && (
          <div className="mt-4 p-3 bg-green-100 dark:bg-green-900/30 border-l-4 border-green-500 text-green-700 dark:text-green-200 rounded-md shadow-sm" role="alert">
            {notification}
          </div>
        )}
        {error && <div className="mt-4 p-3 bg-red-100 dark:bg-red-900/20 text-red-700 dark:text-red-300 rounded-lg">{error}</div>}
      </section>

      <div className="relative">
        <div className="flex flex-wrap justify-center gap-8">
          {schema?.schemas.map((table) => {
            const relationFields = schema.relations.flatMap((r) => {
              if (r.fromTable === table.tableName) return [r.fromColumn];
              if (r.toTable === table.tableName) return [r.toColumn];
              return [];
            });
            const isDefaultTable = table.tableName === '관리원부 (masterData)' || table.tableName === '관리비청구 (detailData)';
            return (
              <SchemaTableView key={table.tableName} table={table} relationFields={relationFields} isDefaultTable={isDefaultTable} isProcessing={isProcessing} />
            );
          })}
          {(!schema || schema.schemas.length === 0) && (
            <div className="text-center text-gray-500 py-16">
              <p>표시할 테이블이 없습니다.</p>
              <p className="text-sm mt-2">먼저 '엑셀 파일로 테이블 생성' 버튼을 사용하여 테이블을 추가해주세요.</p>
            </div>
          )}
        </div>
      </div>

      {schema && schema.relations.length > 0 && (
        <section className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-lg">
          <h3 className="text-xl font-bold mb-3 text-gray-900 dark:text-gray-100">관계 분석</h3>
          <ul className="space-y-3 text-gray-700 dark:text-gray-300">
            {schema.relations.map((rel, index) => (
              <li key={index} className="flex items-center justify-between gap-4 border-l-4 border-blue-500 pl-4 py-2 bg-gray-50 dark:bg-gray-700/50 rounded-r-md">
                <div>
                  <p>
                    <strong>'{rel.fromTable}'</strong> 테이블의
                    <strong className="text-blue-600 dark:text-blue-400 font-semibold mx-1">'{rel.fromColumn}'</strong>
                    필드는
                    <strong>'{rel.toTable}'</strong> 테이블의
                    <strong className="text-blue-600 dark:text-blue-400 font-semibold mx-1">'{rel.toColumn}'</strong>
                    필드를 참조합니다.
                  </p>
                  <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                    이는 하나의 '{rel.toTable.split(' ')[0]}'에 여러 '{rel.fromTable.split(' ')[0]}' 내역이 존재할 수 있는 <strong>{rel.type}</strong> 관계를 형성합니다.
                  </p>
                </div>
                <button onClick={() => handleDeleteRelation(rel)} disabled={isProcessing} className="p-2 mr-2 text-gray-500 rounded-full flex-shrink-0 hover:bg-red-100 hover:text-red-600 dark:hover:bg-red-900/50 dark:hover:text-red-300 disabled:opacity-50 disabled:cursor-not-allowed" title="이 관계 삭제">
                  <TrashIcon className="h-5 w-5" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <LinkTablesModal isOpen={isLinkingModalOpen} onClose={() => setIsLinkingModalOpen(false)} onLink={handleLinkTables} schema={schema} isLinking={isProcessing} />
      <CreateDatabaseModal isOpen={isCreateDbModalOpen} onClose={() => setIsCreateDbModalOpen(false)} onCreate={handleCreateDatabaseRequest} isCreating={isProcessing} />

      <ConfirmModal
        isOpen={confirmOpen}
        title={confirmAction === 'save' ? '변경사항 저장' : confirmAction === 'reset' ? '데이터베이스 초기화' : confirmAction === 'delete-relation' ? '관계 삭제 확인' : '확인'}
        message={
          confirmAction === 'save'
            ? '변경사항을 저장하시겠습니까?'
            : confirmAction === 'reset'
            ? '정말로 데이터베이스를 초기화하시겠습니까? 이 작업은 되돌릴 수 없습니다.'
            : confirmAction === 'delete-relation'
            ? `정말로 이 관계를 삭제하시겠습니까?`
            : ''
        }
        onConfirm={handleConfirm}
        onCancel={handleCancelConfirm}
      />
    </div>
  );
};

export default DatabaseSchemaView;