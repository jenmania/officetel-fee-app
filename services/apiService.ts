import axios, { isAxiosError } from 'axios';
import { SheetData } from '../types';

// 프론트엔드 앱이 개발/배포 환경에 관계없이 항상 'http://localhost:8080/api/'를 백엔드 주소로 사용하도록 고정합니다.
export const API_BASE_URL = 'http://localhost:8080/api/';


/**
 * Axios 클라이언트는 결정된 API_BASE_URL을 기본 URL(baseURL)로 사용하도록 설정됩니다.
 * 이 방식은 URL 생성 오류를 방지하고 개발 및 배포 환경 모두에서 일관되게 작동합니다.
 */
const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Types from components/server
export interface SchemaField {
    name: string;
    type: string;
    constraints: string;
    description: string;
}

export interface SchemaTable {
    tableName: string;
    fields: SchemaField[];
}

export interface SchemaRelation {
    fromTable: string;
    fromColumn: string;
    toTable: string;
    toColumn: string;
    type: 'One-to-Many';
}

export interface DatabaseSchema {
    schemas: SchemaTable[];
    relations: SchemaRelation[];
}

export interface MysqlDatabasesResponse {
    databases: string[];
}

export interface FieldValuesResponse {
    table: string;
    field: string;
    distinct: boolean;
    limit: number;
    offset: number;
    count: number;
    values: string[];
}


// API functions
export const getMysqlDatabases = async (): Promise<MysqlDatabasesResponse> => {
    const response = await apiClient.get('databases');
    return response.data;
};

export const createDatabase = async (dbName: string, initialize: boolean): Promise<{ message: string }> => {
    const response = await apiClient.post('databases', { database: dbName, initialize });
    return response.data;
};

export const selectMysqlDatabase = async (dbName: string): Promise<{ message: string }> => {
    const response = await apiClient.post('use-database', { database: dbName });
    return response.data;
};

export const getDatabaseSchema = async (): Promise<DatabaseSchema> => {
    const response = await apiClient.get<DatabaseSchema>('schema');
    return response.data;
};

export const getTableData = async (tableName: string): Promise<SheetData> => {
    const response = await apiClient.get<SheetData>(`tables/${encodeURIComponent(tableName)}`);
    return response.data;
};

export const getFieldValues = async (
    tableName: string,
    fieldName: string,
    options: { distinct?: boolean; limit?: number; offset?: number; nonEmpty?: boolean } = {}
): Promise<FieldValuesResponse> => {
    const response = await apiClient.get(`tables/${encodeURIComponent(tableName)}/fields/${encodeURIComponent(fieldName)}`, {
        params: options
    });
    return response.data;
};


export const saveSchemaAndData = async (schema: DatabaseSchema, newTablesData: Record<string, SheetData>, originalSchema: DatabaseSchema | null): Promise<{ message: string }> => {
    const response = await apiClient.post('schema', { schema, newTablesData, originalSchema });
    return response.data;
};

export const resetDatabase = async (): Promise<{ message: string }> => {
    const response = await apiClient.post('database/reset');
    return response.data;
};

export const deleteMysqlDatabase = async (dbName: string): Promise<{ message: string }> => {
    const response = await apiClient.post('databases/delete', {
      database: dbName,
      confirm: true,
    });
    return response.data;
};

export const loginUser = async (id: string, password: string): Promise<{ buildings: string[] }> => {
    const response = await apiClient.post<{
        ok: boolean;
        code: string;
        message?: string;
        buildings?: string[];
    }>('auth/login', { id, password });

    const { data } = response;
    if (data && data.ok) {
        return { buildings: data.buildings || [] };
    } else {
        throw new Error(data.message || '로그인에 실패했습니다. 서버 응답을 확인하세요.');
    }
};


/**
 * API 호출에서 발생한 오류를 사용자 친화적인 메시지 문자열로 변환합니다.
 * Axios 오류의 경우, 백엔드에서 보낸 응답 메시지를 추출하려고 시도합니다.
 * @param error 알 수 없는 타입의 오류 객체
 * @returns 표시하기에 적합한 오류 메시지 문자열
 */
export const getApiErrorMessage = (error: unknown): string => {
    if (isAxiosError(error)) {
        // 백엔드가 응답 본문에 'message' 필드를 포함하여 오류를 보낸 경우
        if (error.response?.data?.message) {
            return error.response.data.message;
        }
        // 그렇지 않은 경우, 일반적인 Axios 오류 메시지 사용
        return error.message;
    }
    // Axios 오류가 아닌 경우 (예: 네트워크 오류 전의 설정 오류)
    if (error instanceof Error) {
        return error.message;
    }
    // 알 수 없는 오류 유형 처리
    return '알 수 없는 오류가 발생했습니다. 콘솔을 확인해주세요.';
};